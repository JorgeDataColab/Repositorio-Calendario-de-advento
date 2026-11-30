/**
 * Alternativa à configuração pelo browser: cria um administrador a partir
 * da linha de comandos do servidor (só quem tem acesso ao servidor o pode fazer).
 *
 *   npm run create-admin -- --name "Ana Silva" --email ana@empresa.pt [--username ana]
 *
 * A palavra-passe é pedida no terminal (sem eco) ou lida de ADMIN_PASSWORD.
 */
import readline from 'node:readline'
import { closeDb, isoNow, ready, run } from '../db.ts'
import { hashPassword } from '../lib/passwords.ts'
import { emailSchema, nameSchema, optionalUsername, passwordSchema } from '../lib/validation.ts'

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : undefined
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    const rlx = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream }
    let asked = false
    rlx._writeToOutput = (s: string) => {
      if (!asked) {
        rlx.output.write(s)
        asked = true
      } else if (s.includes('\n')) rlx.output.write('\n')
    }
    rl.question(question, (a) => {
      rl.close()
      resolve(a)
    })
  })
}

async function main() {
  const name = nameSchema.parse(arg('name'))
  const email = emailSchema.parse(arg('email'))
  const username = optionalUsername.parse(arg('username'))
  const password = passwordSchema.parse(process.env.ADMIN_PASSWORD ?? (await askHidden('Palavra-passe do administrador: ')))
  const t = isoNow()
  await ready()
  await run(
    `INSERT INTO users (name, email, username, password_hash, role, active, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'admin', 1, $5, $5)`,
    [name, email, username, await hashPassword(password), t],
  )
  console.log(`Administrador criado: ${name} <${email}>`)
  await closeDb()
}

main().catch((e) => {
  console.error('Não foi possível criar o administrador:', e?.issues?.[0]?.message ?? e.message)
  process.exit(1)
})
