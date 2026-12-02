// 사용법: node scripts/reset-password.mjs <username>
// 이미 있는 사용자의 비밀번호만 바꾼다 (표시이름은 그대로). 바꾸면 그 사용자의 로그인은 모두 끊긴다.
// 비밀번호는 프롬프트로 받거나 NEW_USER_PASSWORD 환경변수로 넘긴다.
import { createInterface } from "node:readline";
import postgres from "postgres";
import { hashPassword } from "../lib/password.mjs";

const username = process.argv[2]?.trim().toLowerCase();
if (!username) {
  console.error("usage: node scripts/reset-password.mjs <username>");
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.startsWith(question)) rl.output.write(question);
    };
    rl.question(question, (answer) => {
      rl.output.write("\n");
      rl.close();
      resolve(answer);
    });
  });
}

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const [user] = await sql`select id, display_name from users where username = ${username}`;
  if (!user) {
    const rows = await sql`select username from users order by id`;
    console.error(`"${username}" 사용자가 없습니다. 있는 아이디: ${rows.map((r) => r.username).join(", ") || "(없음)"}`);
    process.exitCode = 1;
  } else {
    let password = process.env.NEW_USER_PASSWORD;
    if (password === undefined) {
      password = await askHidden("new password: ");
      const again = await askHidden("again: ");
      if (password !== again) throw new Error("두 비밀번호가 다릅니다.");
    }
    if (password.length < 10 || password.length > 200) throw new Error("비밀번호는 10~200자여야 합니다.");

    const hash = await hashPassword(password);
    await sql.begin(async (tx) => {
      await tx`update users set password_hash = ${hash} where id = ${user.id}`;
      await tx`delete from sessions where user_id = ${user.id}`;
    });
    console.log(`"${username}" (${user.display_name}) 비밀번호를 바꿨습니다. 기존 로그인은 모두 끊겼습니다.`);
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
