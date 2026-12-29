/** GIS-MHS on-demand Notion reader. Deploy as a read-only Apps Script web app.
 * Credentials are set in Script Properties, never in GitHub or returned JSON.
 */
const API='https://api.notion.com/v1/';
const SINCE='2026-11-25';
const VERSION='2025-09-03';
function notionRequest_(path, body, token) {
  const opt={method:body?'post':'get',headers:{Authorization:'Bearer '+token,'Notion-Version':VERSION},muteHttpExceptions:true};
  if(body){opt.contentType='application/json';opt.payload=JSON.stringify(body)}
  for(let retry=0;retry<3;retry++){
    const r=UrlFetchApp.fetch(API+path,opt),status=r.getResponseCode();
    if(status===200)return JSON.parse(r.getContentText());
    if(status===429){Utilities.sleep(1100*(retry+1));continue}
    throw Error('NOTION_HTTP_'+status);
  }
  throw Error('NOTION_RATE_LIMIT');
}
function queryPages_(id, token){
  let pages=[],cursor;
  do{const body={filter:{property:'날짜',date:{on_or_after:SINCE}},sorts:[{property:'날짜',direction:'ascending'}],page_size:100};if(cursor)body.start_cursor=cursor;
    const r=notionRequest_('data_sources/'+id+'/query',body,token);pages.push(...r.results);cursor=r.has_more?r.next_cursor:null;
  }while(cursor);return pages;
}
function lines_(id,token){
  let result=[],cursor;
  do{const r=notionRequest_('blocks/'+id+'/children?page_size=100'+(cursor?'&start_cursor='+encodeURIComponent(cursor):''),null,token);
    for(const b of r.results){const item=b[b.type];if(!item||!Array.isArray(item.rich_text))continue;result.push(...item.rich_text.map(t=>t.plain_text||'').join('').split(/[\r\n]+/));}
    cursor=r.has_more?r.next_cursor:null;
  }while(cursor);return result;
}
function parseFaults_(day,lines){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return [];
  const result=[];let active=false;
  const time=s=>s.slice(0,2)+':'+s.slice(2), mins=s=>+s.slice(0,2)*60 + +s.slice(2);
  for(const raw of lines){const line=String(raw).trim();
    if(/^점검\s*일지\s*[:：]?$/.test(line)){active=true;continue}
    if(!active)continue;
    if(/^(투입인원|작업상세|작업내용\s*[:：]|특이사항\s*[:：])/.test(line)){active=false;continue}
    const m=line.match(/^([01]\d|2[0-3])([0-5]\d)\s*(?:~|-|–)?\s*(?:익일\s*)?([01]\d|2[0-3])([0-5]\d)\s+(.+)$/);if(!m)continue;
    const title=m[5].trim();
    if(!/(고장\s*수리|장애\s*(?:복구|조치|수리)|단선.*(?:복구|수리)|(?:긴급|임시)\s*복구)/.test(title)||/(예정|예상|계획|의심|미복구|미완료|요청사항|대기|추후)/.test(title))continue;
    // Do not forward internal network data, personal contact numbers, links or credentials.
    if(/(?:https?:\/\/|\b(?:\d{1,3}\.){3}\d{1,3}\b|\b01[016789][- ]?\d{3,4}[- ]?\d{4}\b|비밀번호|암호|토큰|계정|password|secret|api[_ -]?key)/i.test(title)||title.length>180)continue;
    const a=m[1]+m[2],b=m[3]+m[4];let duration=mins(b)-mins(a),end=time(b),detail='노션 점검일지 시간 기록';
    if(duration<0){duration+=1440;end='';detail='노션 점검일지 기록: 종료 다음 날 '+time(b)}
    const route=(title.match(/제2중부선|제1순환선|중부선|경부선|영동선|수도권제1순환선|중부내륙선/)||[''])[0];
    const place=(title.match(/서울경기본부|[가-힣0-9]+(?:영업소|지사|휴게소|졸음쉼터)|하번천|이천/)||[route])[0];
    const device=(title.match(/방범CCTV 운영PC|방범CCTV|광케이블|일반전화|CCTV|VMS|VSL|FAX|ROADM|PTN|OFD|L2|방송|교환기|서버/i)||[''])[0];
    const key='notion-fault-'+day+'-'+a;
    if(result.some(r=>r.recordId===key))continue; // ambiguous same-time rows: do not duplicate automatically
    result.push({source:'notion',kind:'fault',date:day,start:time(a),end,place,title,device,detail,route,minutes:duration,recordId:key});
  }
  return result;
}
function getFaults_(){
  const props=PropertiesService.getScriptProperties(),token=props.getProperty('NOTION_READ_TOKEN'),id=props.getProperty('NOTION_DATA_SOURCE_ID');
  if(!token||!id||!(/^[0-9a-f-]{32,36}$/i.test(id)))throw Error('NOTION_NOT_CONFIGURED');
  const pages=queryPages_(id,token),stored=props.getProperties(),all=[];
  for(const page of pages){const date=page.properties?.['날짜']?.date?.start?.slice(0,10);if(!date)continue;
    const key='fault-v1-'+page.id;let cache;
    try{cache=JSON.parse(stored[key]||'null')}catch(_){}
    if(cache&&cache.edited===page.last_edited_time&&cache.date===date){all.push(...cache.records);continue}
    const records=parseFaults_(date,lines_(page.id,token));all.push(...records);
    const value=JSON.stringify({edited:page.last_edited_time,date,records});
    try{if(value.length<8000)props.setProperty(key,value)}catch(_){} // cache full: still return live data
    Utilities.sleep(350);
  }
  const unique=new Map(all.map(r=>[r.recordId,r]));return [...unique.values()].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
}
function doGet(){
  let output;let lock;
  try{lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('BUSY');output={version:1,updatedAt:new Date().toISOString(),records:getFaults_()}}
  catch(e){output={version:1,error:/^NOTION_|^BUSY$/.test(String(e.message))?String(e.message):'LIVE_SOURCE_ERROR'}}
  finally{if(lock&&lock.hasLock())lock.releaseLock()}
  return ContentService.createTextOutput(JSON.stringify(output)).setMimeType(ContentService.MimeType.JSON);
}
