import "server-only";
import { randomBytes } from "node:crypto";
import { DiceRoll, NumberGenerator } from "@dice-roller/rpg-dice-roller";
import { HttpError } from "./http";
import { DICE_MAX_COUNT, DICE_SIDES, type DiceResult, type DieSides } from "./types";

// 주사위는 항상 서버에서, OS 암호학적 난수로 굴린다. 클라이언트가 보낸 결과는 받지 않는다.
// (라이브러리 내장 engines.nodeCrypto 는 ESM 에서 require 를 써서 동작하지 않으므로 직접 넣는다.
//  random-js 엔진 규약: next() 가 32비트 정수를 돌려주면 된다.)
const cryptoEngine = {
  next: () => randomBytes(4).readInt32LE(0),
};
NumberGenerator.generator.engine = cryptoEngine;

/**
 * 클라이언트 요청: [{ sides: 6, count: 2 }, { sides: 20, count: 1 }] (누른 순서 유지)
 * 허용된 면 수·개수만 받아서 표기법("2d6+1d20")을 서버가 직접 만든다.
 */
export function parseDiceRequest(raw: unknown): { sides: DieSides; count: number }[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > DICE_SIDES.length) throw new HttpError(400, "주사위 요청이 올바르지 않습니다.");

  const groups: { sides: DieSides; count: number }[] = [];
  for (const item of raw) {
    const sides = (item as { sides?: unknown })?.sides;
    const count = (item as { count?: unknown })?.count;
    if (!(DICE_SIDES as readonly unknown[]).includes(sides) || typeof count !== "number" || !Number.isInteger(count) || count < 1) {
      throw new HttpError(400, "주사위 요청이 올바르지 않습니다.");
    }
    if (groups.some((g) => g.sides === sides)) throw new HttpError(400, "주사위 요청이 올바르지 않습니다.");
    groups.push({ sides: sides as DieSides, count });
  }
  if (groups.reduce((n, g) => n + g.count, 0) > DICE_MAX_COUNT) {
    throw new HttpError(400, `주사위는 한 번에 ${DICE_MAX_COUNT}개까지 굴릴 수 있습니다.`);
  }
  return groups;
}

export function rollDice(groups: { sides: DieSides; count: number }[]): DiceResult | null {
  if (groups.length === 0) return null;
  const notation = groups.map((g) => `${g.count}d${g.sides}`).join("+");
  const roll = new DiceRoll(notation);

  // roll.rolls 는 [RollResults, "+", RollResults, ...] 형태. 주사위 묶음만 순서대로 꺼낸다.
  const results = roll.rolls.filter(
    (r): r is Extract<(typeof roll.rolls)[number], { rolls: unknown }> => typeof r === "object" && "rolls" in r,
  );
  return {
    notation,
    groups: groups.map((g, i) => ({
      sides: g.sides,
      rolls: (results[i].rolls as { value: number }[]).map((r) => r.value),
    })),
    total: roll.total,
  };
}
