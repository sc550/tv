// 金鹰资源 EasyBox 1.6.0 V19 内置播放器直连优化版
// 基于 V7：全局屏蔽 + 全部子分类并发请求 + 异步 HTTP + 短时内存缓存。
// 注意：使用运行时提供的 http() Promise 接口，不再使用同步 req() 阻塞请求。

const API="https://jyzyapi.com/provide/vod/";
const YEARS=["2026","2025","2024","2023","2022","2021","2020","2019","2018","2017","2016","2015","2010年代","更早"];
const AREAS=["大陆","香港","台湾","美国","韩国","日本","英国","泰国","法国","德国","其他"];
const SORTS=[{n:"时间",v:"time"},{n:"人气",v:"hits"},{n:"评分",v:"score"}];
const BLOCK_CATEGORY_WORDS=["伦理片","倫理片","伦理","预告片","預告片","预告","日本动漫","日本動畫","日本动画"];
const BLOCK_TITLE_WORDS=["预告片","預告片","预告","日本动漫","日本動畫","日本动画","伦理片","倫理片"];
const CACHE_TTL=45000;
const memCache={};
let classCache=null, blockedIds={};

function s(v){return v==null?"":String(v);}
function enc(v){return encodeURIComponent(s(v));}
function apiUrl(p){return API+"?"+Object.keys(p).filter(k=>p[k]!==undefined&&p[k]!==null&&p[k]!=="").map(k=>enc(k)+"="+enc(p[k])).join("&");}
function arr(v){return Array.isArray(v)?v:[];}
function hasAny(value,words){const t=s(value).toLowerCase();return words.some(w=>t.indexOf(String(w).toLowerCase())>=0);}
function isBlockedCategory(c){return hasAny(c.type_name,BLOCK_CATEGORY_WORDS);}
function isBlockedItem(v){
  const typeId=s(v.type_id||v.typeid||v.typeId);
  if(typeId&&blockedIds[typeId])return true;
  return hasAny(v.type_name,BLOCK_CATEGORY_WORDS)||hasAny(v.vod_class,BLOCK_CATEGORY_WORDS)||hasAny(v.vod_name,BLOCK_TITLE_WORDS);
}
async function getJson(url,ttl){
  const now=Date.now(), cached=memCache[url];
  if(ttl!==0&&cached&&now-cached.time<CACHE_TTL)return cached.data;
  const r=await http(url,{timeout:15000,headers:{"User-Agent":"Mozilla/5.0"}});
  if(!r||Number(r.code)<200||Number(r.code)>=300)throw new Error("金鹰接口请求失败："+url);
  const data=typeof r.content==="string"?JSON.parse(r.content):r.content;
  if(ttl!==0)memCache[url]={time:now,data:data};
  return data;
}
async function getClasses(force){
  if(!classCache||force){
    const d=await getJson(apiUrl({ac:"list"}),force?0:CACHE_TTL);
    classCache=arr(d.class);blockedIds={};
    classCache.forEach(c=>{if(isBlockedCategory(c))blockedIds[s(c.type_id)]=true;});
    let changed=true;
    while(changed){changed=false;classCache.forEach(c=>{
      const pid=s(c.type_pid||0),id=s(c.type_id);
      if(blockedIds[pid]&&!blockedIds[id]){blockedIds[id]=true;changed=true;}
    });}
  }
  return classCache;
}
function opts(a){return [{n:"全部",v:""}].concat(a);}
function makeFilters(root,all){
  const kids=all.filter(c=>String(c.type_pid||0)===String(root.type_id)&&!isBlockedCategory(c)&&!blockedIds[s(c.type_id)]);
  const f=[];
  if(kids.length)f.push({key:"subtype",name:"类型",init:"",value:opts(kids.map(c=>({n:s(c.type_name),v:s(c.type_id)})))});
  f.push({key:"year",name:"年份",init:"",value:opts(YEARS.map(y=>({n:y,v:y})))});
  f.push({key:"area",name:"地区",init:"",value:opts(AREAS.map(a=>({n:a,v:a})))});
  f.push({key:"by",name:"排序",init:"time",value:SORTS});
  return f;
}
function normalize(v){
  return {vod_id:s(v.vod_id),type_id:s(v.type_id||v.typeid||v.typeId),vod_name:s(v.vod_name),vod_pic:s(v.vod_pic),
    vod_remarks:s(v.vod_remarks||v.vod_continu||v.vod_total),type_name:s(v.type_name),vod_class:s(v.vod_class),
    vod_year:s(v.vod_year),vod_area:s(v.vod_area),vod_actor:s(v.vod_actor),vod_director:s(v.vod_director),
    vod_content:s(v.vod_content),vod_time_add:s(v.vod_time_add),vod_time:s(v.vod_time),
    vod_hits:s(v.vod_hits),vod_score:s(v.vod_score)};
}
function cleanRows(rows){return arr(rows).filter(v=>!isBlockedItem(v)).map(normalize);}
function result(d,p){
  const rows=cleanRows(d.list);
  return {list:rows,page:Number(d.page||p||1),pagecount:Number(d.pagecount||1),limit:Number(d.limit||20),total:rows.length};
}
async function fetchCategory(c,pg,extra){
  const q={ac:"videolist",t:s(c.type_id),pg:pg};
  if(extra.year)q.year=extra.year;if(extra.area)q.area=extra.area;if(extra.by)q.by=extra.by;
  return await getJson(apiUrl(q),CACHE_TTL);
}
function sortRows(rows,by){
  if(by==="hits")rows.sort((a,b)=>Number(b.vod_hits||0)-Number(a.vod_hits||0));
  else if(by==="score")rows.sort((a,b)=>Number(b.vod_score||0)-Number(a.vod_score||0));
  else rows.sort((a,b)=>Number(b.vod_time_add||b.vod_time||0)-Number(a.vod_time_add||a.vod_time||0));
}
async function mergeAll(children,pg,extra){
  // 所有子分类请求并发执行，显著缩短“全部”等待时间。
  const tasks=children.map(c=>fetchCategory(c,pg,extra).then(d=>({ok:true,data:d})).catch(e=>({ok:false,error:s(e)})));
  const settled=await Promise.all(tasks);
  const merged=[],seen={};let pagecount=1,limit=0,success=0;
  settled.forEach(item=>{
    if(!item.ok)return;
    success++;
    const d=item.data,rows=cleanRows(d.list);
    pagecount=Math.max(pagecount,Number(d.pagecount||1));limit+=Number(d.limit||rows.length);
    rows.forEach(v=>{if(v.vod_id&&!seen[v.vod_id]){seen[v.vod_id]=true;merged.push(v);}});
  });
  if(!success&&children.length)throw new Error("金鹰子分类请求均失败");
  sortRows(merged,s(extra.by));
  return {list:merged,page:Number(pg),pagecount:pagecount,limit:limit,total:merged.length};
}
function detailItem(v){
  return {vod_id:s(v.vod_id),vod_name:s(v.vod_name),vod_pic:s(v.vod_pic),type_name:s(v.type_name),
    vod_year:s(v.vod_year),vod_area:s(v.vod_area),vod_lang:s(v.vod_lang),vod_remarks:s(v.vod_remarks),
    vod_actor:s(v.vod_actor),vod_director:s(v.vod_director),vod_content:s(v.vod_content),
    vod_play_from:s(v.vod_play_from),vod_play_url:s(v.vod_play_url)};
}
async function safeHomeList(){
  // 首页优先取第一页；若屏蔽后内容不足，再补取后续页。
  const out=[],seen={};let lastPage=1,lastCount=1,limit=20;
  for(let p=1;p<=4;p++){
    const d=await getJson(apiUrl({ac:"videolist",pg:p}),CACHE_TTL);
    const rows=cleanRows(d.list);
    lastPage=Number(d.page||p);lastCount=Number(d.pagecount||1);limit=Number(d.limit||20);
    rows.forEach(v=>{if(v.vod_id&&!seen[v.vod_id]){seen[v.vod_id]=true;out.push(v);}});
    if(out.length>=20||p>=lastCount)break;
  }
  return {list:out,page:1,pagecount:lastCount,limit:limit,total:out.length};
}
export default {
  async init(ext){classCache=null;blockedIds={};},
  async home(filter){
    const all=await getClasses(true);
    const roots=all.filter(c=>(!c.type_pid||String(c.type_pid)==="0")&&!isBlockedCategory(c)&&!blockedIds[s(c.type_id)]);
    const filters={};roots.forEach(c=>{filters[s(c.type_id)]=makeFilters(c,all);});
    return JSON.stringify({class:roots.map(c=>({type_id:s(c.type_id),type_name:s(c.type_name)})),filters:filters});
  },
  async homeVod(){await getClasses();return JSON.stringify(await safeHomeList());},
  async category(tid,pg,filter,extend){
    const x=extend||{},p=Math.max(1,Number(pg||1)),all=await getClasses();
    const children=all.filter(c=>String(c.type_pid||0)===String(tid)&&!isBlockedCategory(c)&&!blockedIds[s(c.type_id)]);
    const selected=s(x.subtype),extra={year:s(x.year),area:s(x.area),by:s(x.by)};
    if(!selected&&children.length)return JSON.stringify(await mergeAll(children,p,extra));
    const target=selected||s(tid);
    if(blockedIds[target])return JSON.stringify({list:[],page:p,pagecount:1,total:0});
    const q={ac:"videolist",t:target,pg:p};
    if(extra.year)q.year=extra.year;if(extra.area)q.area=extra.area;if(extra.by)q.by=extra.by;
    return JSON.stringify(result(await getJson(apiUrl(q),CACHE_TTL),p));
  },
  async detail(id){
    await getClasses();
    const d=await getJson(apiUrl({ac:"detail",ids:id}),CACHE_TTL);
    return JSON.stringify({list:arr(d.list).filter(v=>!isBlockedItem(v)).map(detailItem)});
  },
  async search(wd,quick,pg){
    await getClasses();
    const p=Math.max(1,Number(pg||1));
    return JSON.stringify(result(await getJson(apiUrl({ac:"videolist",wd:wd,pg:p}),CACHE_TTL),p));
  },
  async play(flag,id,flags){
    let u=s(id).trim();
    const f=s(flag).trim().toLowerCase();
    if(!u)return JSON.stringify({parse:0,url:"",msg:"播放地址为空"});

    const isCloud=f.indexOf("jinyingyun")>=0 || f.indexOf("金鹰云")>=0;
    const isM3u8=f.indexOf("jinyingm3u8")>=0 || f.indexOf("金鹰m3u8")>=0;
    const decodeOnce = (v) => {
      try{return decodeURIComponent(String(v||""));}catch(e){return String(v||"");}
    };

    // 兼容影视仓已经生成的本地 m3u8 代理包装，只剥离包装，不把解析网页再次套入代理。
    for(let n=0;n<6;n++){
      const m=u.match(/^https?:\/\/127\.0\.0\.1:9978\/m3u8\.m3u8\?url=(.+)$/i);
      if(!m)break;
      u=decodeOnce(m[1]).trim();
    }

    // 兼容旧版本错误的 /play/<编码视频地址> 格式，恢复为真实视频源。
    const malformed=u.match(/^https?:\/\/hd\.iapijy\.com\/play\/(.+)$/i);
    if(malformed){
      let target=malformed[1].trim();
      for(let n=0;n<4 && !/^https?:\/\//i.test(target);n++){
        const next=decodeOnce(target).trim();
        if(next===target)break;
        target=next;
      }
      if(/^https?:\/\//i.test(target))u=target;
    }

    // 金鹰 M3U8 专属线路的 id 本身就是 .m3u8 媒体地址。
    // V19 优化：直接交给播放器，不再触发影视仓本地 9978 M3U8 代理，
    // 用于排查内置播放器经过本地代理后长时间播放出现缓冲的问题。
    // 不调用 hd.iapijy.com 网页解析器，也不改变原始媒体 URL。
    if(isM3u8){
      return JSON.stringify({parse:0,url:u});
    }

    // 金鹰云保持 V18 已验证的直传方式，避免影响正常线路。
    if(isCloud){
      return JSON.stringify({parse:1,url:u});
    }

    if(/\.(m3u8|mp4|mpd|flv)([?#].*)?$/i.test(u))return JSON.stringify({parse:0,url:u});
    return JSON.stringify({parse:1,url:u});
  },
  async destroy(){}
};
