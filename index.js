const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')
const fs = require('fs')
const pino = require('pino')

if(!fs.existsSync('./database')) fs.mkdirSync('./database')
const dbPesan = './database/pesan.json'
if(!fs.existsSync(dbPesan)) fs.writeFileSync(dbPesan, '{}')

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session')
    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        syncFullHistory: false,
        markOnlineOnConnect: false
    })

    sock.ev.on('creds.update', saveCreds)
    if(!sock.authState.creds.registered) {
        const phoneNumber = '6282227857911'
        setTimeout(async () => {
            let code = await sock.requestPairingCode(phoneNumber)
            code = code?.match(/.{1,4}/g)?.join('-') || code
            console.log('KODE PAIRING LU: ', code)
        }, 3000)
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update
        if(connection === 'open') {
            console.log('Bot udah nyala woy! Anti Delete ON 🔥')
        }
        if(connection === 'close') {
            const shouldReconnect = lastDisconnect.error?.output?.statusCode!== DisconnectReason.loggedOut
            console.log('Koneksi putus, nyoba nyambung lagi...')
            if(shouldReconnect) startBot()
        }
    })

    sock.ev.on('messages.upsert', async ({ messages }) => {
        try {
            const msg = messages[0]
            if(!msg.message || msg.key.fromMe || msg.key.remoteJid === 'status@broadcast') return

            let data = JSON.parse(fs.readFileSync(dbPesan))
            data[msg.key.id] = msg
            fs.writeFileSync(dbPesan, JSON.stringify(data, null, 2))

            const teks = msg.message.conversation || msg.message.extendedTextMessage?.text || ''
            const dari = msg.key.remoteJid

            if(teks.toLowerCase() === 'ping') {
                await sock.sendMessage(dari, { text: 'Pong! Bot aktif woy 🔥' })
            }
            if(teks.toLowerCase() === 'menu') {
                await sock.sendMessage(dari, { text: '*MENU BOT*\n1. ping\n2. halo\n\nAnti Delete udah ON 🔥' })
            }
            if(teks.toLowerCase() === 'halo') {
                await sock.sendMessage(dari, { text: 'Halo juga bro, bot udah jadi nih' })
            }
        } catch (e) {}
    })

    sock.ev.on('messages.update', async (update) => {
        try {
            for (const { key, update: updateMsg } of update) {
                if (updateMsg?.messageStubType === 1 && updateMsg?.message === null) {
                    let data = JSON.parse(fs.readFileSync(dbPesan))
                    if (data[key.id]) {
                        const msgLama = data[key.id]
                        const pengirim = msgLama.key.participant || msgLama.key.remoteJid

                        const tipeMsg = Object.keys(msgLama.message)[0]
                        let isiPesan = ''
                        if(tipeMsg === 'conversation') {
                            isiPesan = msgLama.message.conversation
                        } else if(tipeMsg === 'extendedTextMessage') {
                            isiPesan = msgLama.message.extendedTextMessage.text
                        } else if(tipeMsg === 'imageMessage') {
                            isiPesan = msgLama.message.imageMessage.caption || '[Gambar]'
                        } else if(tipeMsg === 'videoMessage') {
                            isiPesan = msgLama.message.videoMessage.caption || '[Video]'
                        } else if(tipeMsg === 'stickerMessage') {
                            isiPesan = '[Stiker]'
                        } else {
                            isiPesan = '[Pesan media/dokumen]'
                        }

                        let text = `Ngapain di hapus brow\n`
                        text += `Isi pesan mu tadi: "${isiPesan}"\n`
                        text += `Wkwk🤣`

                        await sock.sendMessage(msgLama.key.remoteJid, { text: text, mentions: [pengirim] })

                        delete data[key.id]
                        fs.writeFileSync(dbPesan, JSON.stringify(data, null, 2))
                    }
                }
            }
        } catch (e) {
            console.log('Error antidelete:', e)
        }
    })
}

startBot()
