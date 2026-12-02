import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getTodoColumns } from "@/lib/todos";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { TodoBoard, TodoHeader } from "./todo-board";

export default function TodoPage() {
  return (
    // 두 사람의 목록을 좌/우로 나란히 둔다 (모바일도 나란히). 목록만 안에서 스크롤한다.
    <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <Suspense fallback={<TodoHeader />}>
        <Board />
      </Suspense>
    </main>
  );
}

async function Board() {
  const user = await requireUser();
  const columns = await getTodoColumns();
  // 링크로 다시 들어오면 보관돼 있던 옛 목록 대신 새로 받은 목록으로 시작한다.
  return (
    <ResetOnNavigate>
      <TodoBoard columns={columns} meId={user.id} />
    </ResetOnNavigate>
  );
}
