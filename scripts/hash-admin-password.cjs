const readline = require("node:readline/promises")
const { Writable } = require("node:stream")
const { hashPassword } = require("../lib/admin-password.cjs")

async function main() {
  if (process.argv.length !== 2) throw new Error()
  const input = process.stdin
  const rl = readline.createInterface({
    input, terminal: !!input.isTTY, historySize: 0,
    output: new Writable({ write(_chunk, _encoding, done) { done() } }),
  })
  rl.on("SIGINT", () => rl.close())
  try {
    if (input.isTTY) process.stderr.write("Пароль администратора (ввод скрыт) ")
    const controller = new AbortController()
    rl.on("close", () => controller.abort())
    const password = await rl.question("", { signal: controller.signal })
    rl.close()
    if (input.isTTY) process.stderr.write("\n")
    console.log(await hashPassword(password))
  } finally {
    rl.close()
  }
}

main().catch(() => {
  console.error("Введите пароль через stdin без аргументов. Нужно от 12 символов, минимум 6 разных, без пробелов по краям.")
  process.exitCode = 1
})
