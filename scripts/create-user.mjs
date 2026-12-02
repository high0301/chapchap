// 사용법: node scripts/create-user.mjs <username> <표시이름>
// 이미 있는 username 이면 비밀번호와 표시이름을 갱신한다.
import { createInterface } from "node:readline";
import postgres from "postgres";
import { hashPassword } from "../lib/password.mjs";

const [username, displayName] = process.argv.slice(2);
if (!username || !displayName || !/^[a-z0-9_]{3,32}$/.test(username)) {
  console.error("usage: node scripts/create-user.mjs <username: a-z0-9_ 3~32자> <표시이름>");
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

const password = process.env.NEW_USER_PASSWORD ?? (await askHidden("password: "));
if (password.length < 10) {
  console.error("비밀번호는 10자 이상이어야 합니다.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const hash = await hashPassword(password);
  await sql`
    insert into users (username, display_name, password_hash)
    values (${username}, ${displayName}, ${hash})
    on conflict (username) do update
      set display_name = excluded.display_name, password_hash = excluded.password_hash`;
  // 비밀번호가 바뀌었으면 기존 세션은 모두 끊는다.
  await sql`delete from sessions where user_id = (select id from users where username = ${username})`;
  console.log(`user "${username}" saved`);
} finally {
  await sql.end();
}
