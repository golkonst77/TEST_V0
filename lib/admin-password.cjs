const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto")

// Fixed cost. Never accept arbitrary scrypt parameters from configuration.
const prefix = "scrypt:16384:8:1:"
const validHash = value => typeof value === "string" && value.length === prefix.length + 97
  && value.startsWith(prefix) && /^[a-f0-9]{32}:[a-f0-9]{64}$/.test(value.slice(prefix.length))

function derive(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, Buffer.from(salt, "hex"), 32, { N: 16384, r: 8, p: 1 },
      (error, key) => error ? reject(error) : resolve(key))
  })
}

async function hashPassword(password) {
  if (typeof password !== "string" || password.length < 12 || password !== password.trim()
    || /[\r\n\0]/.test(password) || new Set(password).size < 6 || Buffer.byteLength(password) > 1024
    || /^(?:<.*>|change[-_ ]?me.*|replace[-_ ].*|your[-_ ].*|placeholder.*)$/i.test(password)) {
    throw new Error("Invalid administrator password")
  }
  const salt = randomBytes(16).toString("hex")
  const key = await derive(password, salt)
  return prefix + salt + ":" + key.toString("hex")
}

async function verifyPassword(password, hash) {
  if (!validHash(hash) || typeof password !== "string" || !password || Buffer.byteLength(password) > 1024) return false
  const [salt, expected] = hash.slice(prefix.length).split(":")
  return timingSafeEqual(await derive(password, salt), Buffer.from(expected, "hex"))
}

module.exports = { hashPassword, validHash, verifyPassword }
