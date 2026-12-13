import { Avatar } from "@/app/components/avatar";
import { EmojiText } from "@/app/components/emoji-text";
import type { Post } from "@/lib/types";
import { DiceResultView } from "./dice-result";
import { ScriptResultView } from "./script-result";

/** 발췌 이미지에 담는 글 목록. 화면의 글과 같은 모양(배포용: 둥근 아바타와 말풍선)에서 시간·책갈피·수정 버튼만 뺐다. */
export function ExcerptPosts({ posts, isRight }: { posts: Post[]; /** 오른쪽에 붙일 글인지 (화면과 같게) */ isRight: (post: Post) => boolean }) {
  return (
    <div className="flex flex-col gap-1">
      {posts.map((post) =>
        post.kind === "narration" ? (
          <div key={post.id} className="px-2 py-5">
            {post.body && (
              <p className="text-center text-[14.5px] leading-[1.9] font-bold whitespace-pre-wrap">
                <EmojiText text={post.body} />
              </p>
            )}
            {post.dice && <DiceResultView dice={post.dice} center />}
            {post.script && <ScriptResultView script={post.script} center />}
          </div>
        ) : (
          <div key={post.id} className={`flex gap-3 py-2 ${isRight(post) ? "flex-row-reverse" : ""}`}>
            <Avatar character={post.character!} size={40} className="mt-0.5 rounded-full" />
            <div className={`min-w-0 flex-1 ${isRight(post) ? "flex flex-col items-end" : ""}`}>
              <p className={`text-[13px] font-semibold ${isRight(post) ? "pr-1" : "pl-1"}`}>{post.character!.name}</p>
              {(post.body || post.dice) && (
                <div className={`mt-1 w-fit max-w-full rounded-2xl ${isRight(post) ? "rounded-tr-md" : "rounded-tl-md"} bg-wash/90 px-3.5 py-2`}>
                  {post.body && (
                    <p className="text-[14.5px] leading-[1.75] whitespace-pre-wrap">
                      <EmojiText text={post.body} />
                    </p>
                  )}
                  {post.dice && <DiceResultView dice={post.dice} />}
                </div>
              )}
              {post.script && <ScriptResultView script={post.script} />}
            </div>
          </div>
        ),
      )}
    </div>
  );
}
