import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getTodoCharacter } from "@/lib/todos";
import { ButtonLink } from "@/app/components/button";
import { PageShell } from "@/app/components/page-shell";
import { CharacterEditor } from "./character-editor";

export default function TodoCharacterPage() {
  return (
    <PageShell
      title="Todo Character"
      description="투두 칸 아래에 서는 내 캐릭터입니다. 캐릭터를 누르면 고른 소리와 파티클이 나오며 이미지가 무작위로 바뀝니다. 대사는 나와 상대가 각자 써 넣고(서로 쓴 건 볼 수 없어요), 할 일을 끝낼 때마다 하나씩 뽑혀 말풍선에 나옵니다. 상대에게 줄 선물과 100% 대사도 여기서 몰래 준비해요."
      actions={
        <ButtonLink href="/todo" size="md" variant="subtle">
          ← Todo
        </ButtonLink>
      }
    >
      <Suspense fallback={null}>
        <Editor />
      </Suspense>
    </PageShell>
  );
}

async function Editor() {
  const user = await requireUser();
  const { images, sound, particle, lines, partner } = await getTodoCharacter(user.id);
  return <CharacterEditor images={images} sound={sound} particle={particle} lines={lines} partner={partner} />;
}
