// 金鹰资源 EasyBox 1.6.0 二级分类版
// 采用 TVBox Spider 的 folder/action 子列表机制：一级分类 -> 二级分类文件夹 -> 影片。
const API = "https://jyzyapi.com/provide/vod/";

function enc(v) { return encodeURIComponent(String(v == null ? "" : v)); }
function apiUrl(params) {
  return API + "?" + Object.keys(params).map(k => enc(k) + "=" + enc(params[k])).join("&");
}
function getJson(url) {
  const r = req(url, { timeout: 20000, headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r || Number(r.code) < 200 || Number(r.code) >= 300) {
    throw new Error("金鹰接口请求失败，HTTP " + (r ? r.code : "无响应"));
  }
  return typeof r.content === "string" ? JSON.parse(r.content) : r.content;
}
function listOf(d) { return d && Array.isArray(d.list) ? d.list : []; }
function str(v) { return v == null ? "" : String(v); }
function pageResult(d, pg) {
  return {
    list: listOf(d).map(v => ({
      vod_id: str(v.vod_id),
      vod_name: str(v.vod_name),
      vod_pic: str(v.vod_pic),
      vod_remarks: str(v.vod_remarks || v.vod_continu || v.vod_total),
      type_name: str(v.type_name),
      vod_year: str(v.vod_year),
      vod_area: str(v.vod_area),
      vod_actor: str(v.vod_actor),
      vod_director: str(v.vod_director),
      vod_content: str(v.vod_content)
    })),
    page: Number(d.page || pg || 1),
    pagecount: Number(d.pagecount || 1),
    limit: Number(d.limit || 20),
    total: Number(d.total || 0)
  };
}
function parsePlay(v) {
  return {
    vod_id: str(v.vod_id),
    vod_name: str(v.vod_name),
    vod_pic: str(v.vod_pic),
    type_name: str(v.type_name),
    vod_year: str(v.vod_year),
    vod_area: str(v.vod_area),
    vod_lang: str(v.vod_lang),
    vod_remarks: str(v.vod_remarks),
    vod_actor: str(v.vod_actor),
    vod_director: str(v.vod_director),
    vod_content: str(v.vod_content),
    vod_play_from: str(v.vod_play_from),
    vod_play_url: str(v.vod_play_url)
  };
}
function getCategories() {
  const d = getJson(apiUrl({ ac: "list" }));
  return Array.isArray(d.class) ? d.class : [];
}
function isParent(c, all) {
  return all.some(x => String(x.type_pid || 0) === String(c.type_id));
}
function childrenOf(id, all) {
  return all.filter(x => String(x.type_pid || 0) === String(id));
}
function folderCard(child) {
  const target = apiUrl({ ac: "videolist", t: child.type_id, pg: 1 });
  return {
    vod_id: "folder_" + str(child.type_id),
    vod_name: str(child.type_name),
    vod_pic: "",
    vod_remarks: "进入分类",
    vod_tag: "folder",
    action: target
  };
}

export default {
  async init(ext) {},
  async home(filter) {
    const all = getCategories();
    const roots = all.filter(c => !c.type_pid || String(c.type_pid) === "0");
    return JSON.stringify({
      class: roots.map(c => ({
        type_id: str(c.type_id),
        type_name: str(c.type_name)
      })),
      filters: {}
    });
  },
  async homeVod() {
    const d = getJson(apiUrl({ ac: "videolist", pg: 1 }));
    return JSON.stringify(pageResult(d, 1));
  },
  async category(tid, pg, filter, extend) {
    const all = getCategories();
    const parent = all.find(c => String(c.type_id) === String(tid));
    const page = Math.max(1, Number(pg || 1));

    // 一级分类：返回真正的 folder 卡片，点击后由 action URL 请求对应二级分类。
    if (parent && isParent(parent, all)) {
      return JSON.stringify({
        list: childrenOf(tid, all).map(folderCard),
        page: 1,
        pagecount: 1,
        limit: childrenOf(tid, all).length,
        total: childrenOf(tid, all).length
      });
    }

    // 二级分类：按金鹰官方 type_id 请求影片列表。
    const d = getJson(apiUrl({ ac: "videolist", t: tid, pg: page }));
    return JSON.stringify(pageResult(d, page));
  },
  async detail(id) {
    const d = getJson(apiUrl({ ac: "detail", ids: id }));
    return JSON.stringify({ list: listOf(d).map(parsePlay) });
  },
  async search(wd, quick, pg) {
    const page = Math.max(1, Number(pg || 1));
    const d = getJson(apiUrl({ ac: "videolist", wd: wd, pg: page }));
    return JSON.stringify(pageResult(d, page));
  },
  async play(flag, id, flags) {
    const url = str(id);
    if (/\.m3u8([?#].*)?$/i.test(url) && /jinyingm3u8/i.test(str(flag))) {
      return JSON.stringify({
        parse: 1,
        url: "https://hd.iapijy.com/play?url=" + enc(url)
      });
    }
    return JSON.stringify({ parse: 0, url: url });
  },
  async destroy() {}
};
