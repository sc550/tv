// 金鹰资源 EasyBox / TVBox JS Spider
// 说明：脚本直接请求金鹰官方 MacCMS JSON API，不经过自建代理。
const API = "https://jyzyapi.com/provide/vod/";

function qs(obj) {
  return Object.keys(obj).map(k => encodeURIComponent(k) + "=" + encodeURIComponent(obj[k] == null ? "" : String(obj[k]))).join("&");
}
function requestJson(params) {
  const url = API + "?" + qs(params);
  const r = req(url, { timeout: 15000, headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r || r.code < 200 || r.code >= 300) throw new Error("金鹰接口请求失败: " + url);
  return typeof r.content === "string" ? JSON.parse(r.content) : r.content;
}
function arr(v) { return Array.isArray(v) ? v : []; }
function split(v, sep) { return String(v || "").split(sep); }
function clean(v) { return String(v == null ? "" : v); }
function resultList(data) {
  return arr(data && data.list).map(v => ({
    vod_id: clean(v.vod_id),
    vod_name: clean(v.vod_name),
    vod_pic: clean(v.vod_pic),
    vod_remarks: clean(v.vod_remarks || v.vod_continu || v.vod_total),
    vod_year: clean(v.vod_year),
    vod_area: clean(v.vod_area),
    vod_actor: clean(v.vod_actor),
    vod_director: clean(v.vod_director),
    vod_content: clean(v.vod_content)
  }));
}
function categoryData(data) {
  const classes = arr(data && data.class);
  const byId = {};
  classes.forEach(c => { byId[String(c.type_id)] = c; });
  // TVBox 常见 class schema 是平铺列表。保留 type_pid，并给二级分类加父类前缀，
  // 以便在不支持树状分类的客户端里仍能辨认父子关系。
  const list = classes.map(c => {
    const pid = String(c.type_pid == null ? 0 : c.type_pid);
    const parent = pid !== "0" ? byId[pid] : null;
    return {
      type_id: String(c.type_id),
      type_name: parent ? (String(parent.type_name) + " · " + String(c.type_name)) : String(c.type_name),
      type_pid: pid
    };
  });
  return list;
}
function detailItem(v) {
  const froms = split(v.vod_play_from, "$$$");
  const urls = split(v.vod_play_url, "$$$");
  const playFrom = [];
  const playUrl = [];
  for (let i = 0; i < Math.max(froms.length, urls.length); i++) {
    const f = froms[i] || ("线路" + (i + 1));
    const u = urls[i] || "";
    playFrom.push(f);
    playUrl.push(u);
  }
  return {
    vod_id: clean(v.vod_id),
    vod_name: clean(v.vod_name),
    vod_pic: clean(v.vod_pic),
    type_name: clean(v.type_name),
    vod_year: clean(v.vod_year),
    vod_area: clean(v.vod_area),
    vod_lang: clean(v.vod_lang),
    vod_remarks: clean(v.vod_remarks),
    vod_actor: clean(v.vod_actor),
    vod_director: clean(v.vod_director),
    vod_content: clean(v.vod_content),
    vod_play_from: playFrom.join("$$$"),
    vod_play_url: playUrl.join("$$$")
  };
}

export default {
  async init(ext) {},
  async home(filter) {
    const data = requestJson({ ac: "list" });
    return JSON.stringify({ class: categoryData(data), filters: {} });
  },
  async homeVod() {
    const data = requestJson({ ac: "videolist", pg: 1 });
    return JSON.stringify({ list: resultList(data), page: 1, pagecount: Number(data.pagecount || 1), limit: Number(data.limit || 20), total: Number(data.total || 0) });
  },
  async category(tid, pg, filter, extend) {
    const page = Math.max(1, Number(pg || 1));
    const data = requestJson({ ac: "videolist", t: tid, pg: page });
    return JSON.stringify({ list: resultList(data), page: Number(data.page || page), pagecount: Number(data.pagecount || page), limit: Number(data.limit || 20), total: Number(data.total || 0) });
  },
  async detail(id) {
    const data = requestJson({ ac: "detail", ids: id });
    return JSON.stringify({ list: arr(data.list).map(detailItem) });
  },
  async search(wd, quick, pg) {
    const page = Math.max(1, Number(pg || 1));
    const data = requestJson({ ac: "videolist", wd: wd, pg: page });
    return JSON.stringify({ list: resultList(data), page: Number(data.page || page), pagecount: Number(data.pagecount || page), limit: Number(data.limit || 20), total: Number(data.total || 0) });
  },
  async play(flag, id, flags) {
    const url = clean(id);
    if (/^https?:\/\/.*\.m3u8([?#].*)?$/i.test(url) && /jinyingm3u8/i.test(clean(flag))) {
      return JSON.stringify({ parse: 1, url: "https://hd.iapijy.com/play?url=" + encodeURIComponent(url) });
    }
    return JSON.stringify({ parse: 0, url: url });
  },
  async destroy() {}
};
