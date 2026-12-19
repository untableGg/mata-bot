require('dotenv').config()
const { Telegraf } = require('telegraf')
const fs = require('fs')
const axios = require('axios')

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN
const AI_API_URL = process.env.AI_API_URL || 'https://api.apiaifree.com/v1/chat/completions'
const AI_MODEL = process.env.AI_MODEL || 'free-ai'
const IMAGE_API_URL = process.env.IMAGE_API_URL || 'https://image.pollinations.ai/prompt'

if (!BOT_TOKEN) {
  console.log("❌ TELEGRAM_BOT_TOKEN belum di set di .env / Render")
  process.exit(1)
}

const BANNED = ["bocil", "loli", "child", "anak kecil", "underage"]
const isBanned = (t) => BANNED.some(w => t.toLowerCase().includes(w))
const SYSTEM_PROMPT = fs.readFileSync('./prompt.txt', 'utf-8').trim()

let chatHistory = {}
if (fs.existsSync('./memory-tele.json')) {
  try { chatHistory = JSON.parse(fs.readFileSync('./memory-tele.json')) } catch {}
}

function saveMemory() {
  try { fs.writeFileSync('./memory-tele.json', JSON.stringify(chatHistory)) } catch {}
}

async function askFreeAI(jid, prompt) {
  if (!chatHistory[jid]) chatHistory[jid] = []
  chatHistory[jid].push({ role: "user", content: prompt })
  if (chatHistory[jid].length > 20) chatHistory[jid] = chatHistory[jid].slice(-20)

  try {
    const res = await axios.post(AI_API_URL, {
      model: AI_MODEL,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...chatHistory[jid]],
      max_tokens: 1000,
      temperature: 0.7
    }, { timeout: 60000 })

    const reply = res.data.choices?.[0]?.message?.content || "Maaf gak ada jawaban"
    chatHistory[jid].push({ role: "assistant", content: reply })
    saveMemory()
    return reply
  } catch (e) {
    console.log("AI Error:", e.message)
    return "Server cooldown sebentar ya kak 🙏"
  }
}

async function generateImage(prompt) {
  try {
    const url = `${IMAGE_API_URL}/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true`
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 60000 })
    return Buffer.from(res.data)
  } catch (e) {
    console.log("Image Error:", e.message)
    return null
  }
}

const bot = new Telegraf(BOT_TOKEN)

bot.start((ctx) => ctx.reply("Halo kak! Kirim chat aja, atau ketik:\n/gambar kucing fluffy duduk di jendela"))

bot.command('gambar', async (ctx) => {
  const prompt = ctx.message.text.replace('/gambar', '').trim()
  if (!prompt) return ctx.reply("Kirim gini kak:\n/gambar kucing fluffy duduk di jendela")
  if (isBanned(prompt)) return ctx.reply("Maaf kak, prompt itu tidak bisa dibahas 🙏")
  await ctx.reply(`⏳ Lagi gambar: "${prompt}"`)
  const buf = await generateImage(prompt)
  if (buf) await ctx.replyWithPhoto({ source: buf }, { caption: `✅ ${prompt}` })
  else await ctx.reply("Gagal generate kak, coba prompt lain 🙏")
})

bot.command('clear', (ctx) => {
  chatHistory[ctx.from.id] = []
  saveMemory()
  ctx.reply("Memori dihapus kak")
})

bot.on('text', async (ctx) => {
  if (isBanned(ctx.message.text)) return ctx.reply("Maaf kak, topik itu tidak bisa dibahas 🙏")
  const reply = await askFreeAI(ctx.from.id, ctx.message.text)
  await ctx.reply(reply)
})

bot.launch(() => console.log("✅ TELE BOT AKTIF"))
process.once('SIGINT', () => bot.stop('SIGINT'))
process.once('SIGTERM', () => bot.stop('SIGTERM'))
