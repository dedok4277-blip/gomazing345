const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {readMP3}=require('../lib/mp3')
const {label}=require('../lib/music')
const {media}=require('../lib/storage')
test('MP3 со звуковыми кадрами и повреждённые файлы',()=>{
 const bytes=fs.readFileSync(path.join(__dirname,'silence.mp3'))
 const {audio,duration}=readMP3(bytes)
 assert.ok(duration>=2900&&duration<3200)
 assert.equal(audio[0],255)
 for(const invalid of [bytes.subarray(0,200),Buffer.from('bad'),bytes.subarray(0,-10)])assert.throws(()=>readMP3(invalid))
})
test('Названия треков',()=>{
 assert.equal(label('  Пример  '),'Пример')
 for(const invalid of ['','а'.repeat(49),'abc|xyz','{FFFFFF}'])assert.throws(()=>label(invalid))
})
test('Публичный домен и путь игрового инклуда',()=>{
 if(!process.env.PUBLIC_URL){
  const file=fs.readFileSync(path.join(__dirname,'../gameserver/gomazing_audio.inc'),'latin1')
  assert.ok(file.includes(media))
 }
})
