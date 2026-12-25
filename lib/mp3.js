const {problem}=require('./storage')
// Count Layer III frames for both CBR and VBR. Strip ID3 tags before publishing.
function readMP3(buf){
 const bad=()=>problem(422,'Нужен корректный MP3 длительностью от 1 секунды до 15 минут.')
 let i=0,end=buf.length,ms=0,frames=0
 if(buf.toString('ascii',0,3)==='ID3'){
  if(end<10||buf[3]<2||buf[3]>4||buf.subarray(6,10).some(n=>n>127))bad()
  i=10+buf[6]*2097152+buf[7]*16384+buf[8]*128+buf[9]+(buf[3]===4&&buf[5]&16?10:0)
 }
 if(buf.toString('ascii',end-128,end-125)==='TAG')end-=128
 const start=i
 while(i<end){
  if(i+4>end||buf[i]!==255||(buf[i+1]&0xe6)!==0xe2)bad()
  const v=(buf[i+1]>>3)&3, b=buf[i+2]>>4, sr=(buf[i+2]>>2)&3
  if(v===1||b===0||b===15||sr===3)bad()
  const hz=[44100,48000,32000][sr]/(v===3?1:v===2?2:4)
  const kbps=(v===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[b]
  i+=Math.floor((v===3?144000:72000)*kbps/hz)+((buf[i+2]>>1)&1)
  ms+=(v===3?1152:576)*1000/hz
  frames++
 }
 if(i!==end||frames<10||ms<1000||ms>900000)bad()
 return {audio:buf.subarray(start,end),duration:Math.round(ms)}
}


module.exports={readMP3}
