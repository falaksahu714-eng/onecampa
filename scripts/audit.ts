import {readFileSync} from 'fs';import {config} from 'dotenv';config({path:'.env.local'});
const KEY=process.env.GEMINI_API_KEY!;
async function up(bytes:Buffer){const r=await fetch(`https://generativelanguage.googleapis.com/upload/v1beta/files?key=${KEY}`,{method:'POST',headers:{'X-Goog-Upload-Protocol':'raw','Content-Type':'application/pdf'},body:bytes as any});let f=(await r.json()).file;for(let i=0;i<30&&f?.state==='PROCESSING';i++){await new Promise(x=>setTimeout(x,2000));f=await(await fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}?key=${KEY}`)).json();}return f.uri;}
(async()=>{
  const f=process.argv[2];const bytes=readFileSync(f);
  const part = bytes.length<15e6 ? {inline_data:{mime_type:'application/pdf',data:bytes.toString('base64')}} : {file_data:{mime_type:'application/pdf',file_uri:await up(bytes)}};
  const q='Audit this scanned Forest Department PDF. How many DISTINCT projects/coupes (each with its own compartment कक्ष क्रमांक / title) does it contain? Is this ONE coupe plan across multiple pages, or SEPARATE plans? Answer concisely: "N distinct coupes" then list each: compartment/कक्ष + short title + approx #year-phases. If it is one continuous plan, say so.';
  const body={contents:[{parts:[{text:q},part]}],generationConfig:{thinkingConfig:{thinkingBudget:0},maxOutputTokens:2000}};
  const res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${KEY}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await res.json();
  console.log('### '+f.split('/').pop());
  console.log((d?.candidates?.[0]?.content?.parts?.[0]?.text||'(no answer)').trim());
})().catch(e=>console.log('ERR',e.message));
