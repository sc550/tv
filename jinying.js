var rule = {
  title: '金鹰资源',
  host: 'https://jyzyapi.com',
  homeUrl: '/provide/vod/from/jinyingm3u8/at/json',
  url: '/provide/vod/from/jinyingm3u8/at/json?ac=detail&t=fyclass&pg=fypage',
  searchUrl: '/provide/vod/from/jinyingm3u8/at/json?ac=detail&wd=**&pg=fypage',
  detailUrl: '/provide/vod/from/jinyingm3u8/at/json?ac=detail&ids=fyid',
  searchable: 1,
  quickSearch: 1,
  filterable: 1,
  timeout: 10000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'
  },

  class_name: '电影&电视剧&综艺&动漫&短剧',
  class_url: '电影&电视剧&综艺&动漫&短剧',

  class_parse: `js:
    let data = JSON.parse(input);
    let classList = data.class || [];

    let groups = {
      '电影': ['动作片','爱情片','喜剧片','科幻片','恐怖片','剧情片','战争片','记录片','动画片'],
      '电视剧': ['内地剧','欧美剧','香港剧','韩剧','日剧','马泰剧','台湾剧'],
      '综艺': ['大陆综艺','日韩综艺','港台综艺','欧美综艺'],
      '动漫': ['中国动漫','欧美动漫'],
      '短剧': ['古装仙侠','现代都市','穿越年代','言情总裁','重生民国','反转爽剧','脑洞悬疑']
    };

    let result = [];
    Object.keys(groups).forEach(mainName => {
      groups[mainName].forEach(subName => {
        let item = classList.find(v => v.type_name === subName);
        if (item) {
          result.push(mainName + ' / ' + item.type_name + ';' + item.type_id);
        }
      });
    });

    return result.join('@@');
  `,

  一级: `js:
    let data = JSON.parse(input);
    let list = data.list || [];
    let vods = [];

    list.forEach(v => {
      vods.push({
        vod_id: v.vod_id,
        vod_name: v.vod_name,
        vod_pic: v.vod_pic || '',
        vod_remarks: v.vod_remarks || '',
        vod_year: v.vod_year || '',
        vod_area: v.vod_area || '',
        vod_actor: v.vod_actor || '',
        vod_director: v.vod_director || '',
        vod_content: v.vod_content || ''
      });
    });

    return vods;
  `,

  二级: `js:
    let data = JSON.parse(input);
    let v = (data.list && data.list[0]) || {};

    let tabs = [];
    let lists = [];

    if (v.vod_play_from && v.vod_play_url) {
      let froms = String(v.vod_play_from).split('$$$');
      let urls = String(v.vod_play_url).split('$$$');

      froms.forEach((name, i) => {
        tabs.push(name || '线路' + (i + 1));
        lists.push(urls[i] || '');
      });
    }

    return {
      title: v.vod_name || '',
      img: v.vod_pic || '',
      desc: [
        v.vod_remarks,
        v.vod_year,
        v.vod_area,
        v.vod_actor,
        v.vod_director
      ].filter(Boolean).join(' / '),
      content: v.vod_content || '',
      tabs: tabs,
      lists: lists
    };
  `,

  搜索: 'js:rule.一级',

  play_parse: false
};
