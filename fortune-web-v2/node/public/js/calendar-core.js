/**
 * 历法换算内核（泰玄小站）
 *
 * 输入公历年月日（可选时辰），输出：农历日期、四柱干支、生肖、所在节气与下一节气，
 * 并把每一步的中间量一并返回，页面上可以逐条核对「这个结果是怎么来的」。
 *
 * 数据：calendar-data.js（由 tools/gen-calendar-data.js 从开源定朔/定气算法生成，MIT 6tail）
 * 全部为确定性计算：儒略日 + 查表 + 同余，无随机、无网络。
 *
 * 已知简化（页面上同样标注）：
 *   - 节气精确到「时」，分秒取官方年历；换月柱与换年柱在交节当天按日界处理
 *   - 时柱以 23:00 为次日（夜子时归次日）
 */
(function (global) {
  'use strict';
  var D = global.CALENDAR_DATA;
  if (!D) throw new Error('calendar-data.js 未加载');

  var GAN = '甲乙丙丁戊己庚辛壬癸';
  var ZHI = '子丑寅卯辰巳午马羊猴鸡狗猪'.slice(0, 0) + '子丑寅卯辰巳午未申酉戌亥';
  var SHENGXIAO = '鼠牛虎兔龙蛇马羊猴鸡狗猪';
  var CN_NUM = '一二三四五六七八九十';
  var MONTH_CN = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
  var DAY_TEN = ['初', '十', '廿', '三'];

  // 12 个「节」是月柱的起点（不是中气）：项号 → 地支序号
  var JIE_TO_BRANCH = { 0: 1, 2: 2, 4: 3, 6: 4, 8: 5, 10: 6, 12: 7, 14: 8, 16: 9, 18: 10, 20: 11, 22: 0 };

  function val(ch) { return D.alphabet.indexOf(ch); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /** 公历日 → 整数儒略日（当天正午的 JD，与数据表同一约定） */
  function toJd(y, m, d) {
    var days = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(1970, 0, 1)) / 86400000);
    return days + D.jdAnchor;
  }

  /** 数字 → 中文农历日（初一 ~ 三十） */
  function lunarDayCn(n) {
    var tens = Math.floor(n / 10), one = n % 10;
    if (n === 10) return '初十';
    if (n === 20) return '二十';
    if (n === 30) return '三十';
    return DAY_TEN[tens] + (one === 0 ? '十' : CN_NUM[one - 1]);
  }

  function lunarYearCn(y) {
    return String(y).split('').map(function (c) { return '〇一二三四五六七八九'[+c]; }).join('');
  }

  /** 农历某年的 13 个月槽（含闰月插入位） */
  function yearSlots(y) {
    var i = (y - D.from) * D.yearChars;
    var leap = val(D.years[i + 2]);
    var sizes = [];
    for (var k = 0; k < 13; k++) sizes.push(val(D.years[i + 3 + k]));
      var out = [];
    for (var j = 0; j < 13; j++) {
      if (leap > 0 && j === leap) { out.push({ month: leap, leap: true, days: 29 + sizes[j] }); continue; }
      var monthNum = (leap > 0 && j > leap) ? j : j + 1;   // 闰月插位之后，序号要退一格
      if (monthNum > 12) break;                              // 平年第 13 槽是补位，不进日历
      out.push({ month: monthNum, leap: false, days: 29 + sizes[j] });
    }
    return { leap: leap, slots: out, firstJd: 0, startMonth: val(D.years[i]) + 1, startDay: val(D.years[i + 1]) };
  }

  /** 该年第 idx 个节气（0=小寒 … 23=冬至）→ {name, month, day, hour} */
  function termOf(y, idx) {
    var i = (y - D.from) * D.termChars + idx * 2;
    return { name: D.termNames[idx], year: y, day: val(D.terms[i]), hour: val(D.terms[i + 1]) };
  }

  /** 找 jd 所在农历年（正月初一 ≤ jd 的最大年） */
  function lunarYearOf(jd) {
    var y = D.from;
    for (var t = D.from; t <= D.to; t++) {
      var s = yearSlots(t);
      var fj = toJd(t, s.startMonth, s.startDay);
      if (fj <= jd) y = t; else break;
    }
    return y;
  }

  /** 可用区间：起于表内第一个农历年（1900）的正月初一，止于末年 12 月 31 日 */
  var RANGE = (function () {
    var i = 0;                       // 表内第一年 = D.from
    var sm = val(D.years[i]) + 1, sd = val(D.years[i + 1]);
    var minJd = toJd(D.from, sm, sd);
    return { minJd: minJd, maxJd: toJd(D.to, 12, 31), minText: D.from + '-' + sm + '-' + sd, maxText: D.to + '-12-31' };
  })();

  /** 公历 → 农历 */
  function solarToLunar(y, m, d) {
    var jd = toJd(y, m, d);
    if (jd < RANGE.minJd || jd > RANGE.maxJd) {
      throw new Error('本工具支持 ' + RANGE.minText + ' 至 ' + RANGE.maxText + '（表端不完整的边界区间不对外承诺）');
    }
    var ly = lunarYearOf(jd);
    var info = yearSlots(ly);
    var rest = jd - toJd(ly, info.startMonth, info.startDay);
    if (rest < 0) { ly -= 1; info = yearSlots(ly); rest = jd - toJd(ly, info.startMonth, info.startDay); }
    var acc = 0, slot = null, steps = [];
    for (var i = 0; i < info.slots.length; i++) {
      var s = info.slots[i];
      steps.push((s.leap ? '闰' : '') + s.month + '月=' + s.days + '天');
      if (rest < acc + s.days) { slot = s; break; }
      acc += s.days;
    }
    if (!slot) throw new Error(ly + ' 年日历表不自洽（偏移 ' + rest + ' 天越界）');
    var day = rest - acc + 1;
    var text = lunarYearCn(ly) + '年' + (slot.leap ? '闰' : '') + MONTH_CN[slot.month - 1] + '月' + lunarDayCn(day);
    return { lunarYear: ly, lunarMonth: slot.month, isLeap: slot.leap, lunarDay: day, text: text, offsetInYear: rest, slotSteps: steps };
  }

  /** 日柱：儒略日同余（jdAnchor 与偏移量由生成器按参照实现标定） */
  function dayGanzhi(jd) {
    var idx = ((jd + D.dayGzOffset) % 60 + 60) % 60;
    return { index: idx, gan: GAN[idx % 10], zhi: ZHI[idx % 12], text: GAN[idx % 10] + ZHI[idx % 12] };
  }

  /** 年柱（立春为界） */
  function yearGanzhi(y, m, d) {
    var lichun = termOf(y, 2);          // 立春固定在 2 月（表里给日与时）
    var eff = (m < 2 || (m === 2 && d < lichun.day)) ? y - 1 : y;
    var idx = ((eff - 4) % 60 + 60) % 60;
    return { year: eff, index: idx, gan: GAN[idx % 10], zhi: ZHI[idx % 12], text: GAN[idx % 10] + ZHI[idx % 12], shengxiao: SHENGXIAO[((eff - 4) % 12 + 12) % 12] };
  }

  /** 月柱（节为界；月干由年干起五虎遁） */
  function monthGanzhi(y, m, d) {
    var termIdx = -1;
    // 该日所属「节」：在本公历内倒推最近的节，若还没到当年的小寒则归上一年大雪
    var keys = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
    var cur = null, curYear = y;
    for (var i = keys.length - 1; i >= 0; i--) {
      var t = termOf(y, keys[i]);
      var md = t.day, mo = Math.floor((keys[i] + 1) / 2) + 1 > 12 ? 1 : Math.floor((keys[i] + 1) / 2) + 1;
      // 节气序号 → 公历月：小寒=1月, 立春=2月, 惊蛰=3月 …（每两个节气一个月）
      mo = Math.floor(keys[i] / 2) + 1;
      if (m > mo || (m === mo && d >= md)) { cur = keys[i]; break; }
    }
    if (cur === null) { cur = 22; curYear = y - 1; }   // 大雪接管到小寒前（含 1/1—小寒）
    var branch = JIE_TO_BRANCH[cur];
    var yg = yearGanzhi(y, m, d);
    var yinStem = ((yg.index % 10) % 5) * 2 + 2;      // 五虎遁：甲己之年丙作首
    var offset = ((branch - 2) % 12 + 12) % 12;
    var stem = (yinStem + offset) % 10;
    return {
      term: D.termNames[cur], termMonth: Math.floor(cur / 2) + 1, termDay: termOf(curYear, cur).day,
      branch: branch, gan: GAN[stem], zhi: ZHI[branch], text: GAN[stem] + ZHI[branch], refYear: yg.year
    };
  }

  /** 时柱（23:00 起作次日；五鼠遁） */
  function timeGanzhi(jd, hour, minute, dayGz) {
    var h = hour === undefined ? null : hour;
    if (h === null) return null;
    var zhiIdx = Math.floor(((h + 1) % 24) / 2);
    var nextDayGz = (minute === undefined || true) ? dayGz : dayGz;
    var stemBase = (h >= 23) ? ((dayGz.index + 1) % 10) : (dayGz.index % 10);
    var ziStem = (stemBase % 5) * 2;                   // 五鼠遁：甲己还加甲
    var stem = (ziStem + zhiIdx) % 10;
    return { branch: zhiIdx, gan: GAN[stem], zhi: ZHI[zhiIdx], text: GAN[stem] + ZHI[zhiIdx], dayForHour: (h >= 23 ? '次日起用下一日干' : '按当日干起') };
  }

  /** 当前节气区间 + 下一节气 */
  function jieqiState(y, m, d) {
    var cur = null, next = null;
    var seq = [];
    for (var i = 0; i < 24; i++) {
      var t = termOf(y, i);
      var mo = Math.floor(i / 2) + 1;
      seq.push({ idx: i, name: t.name, year: y, month: mo, day: t.day, hour: t.hour });
    }
    for (var j = seq.length - 1; j >= 0; j--) {
      var s = seq[j];
      if (m > s.month || (m === s.month && d >= s.day)) { cur = s; break; }
    }
    if (!cur) { var p = termOf(y - 1, 23); cur = { idx: 23, name: p.name, year: y - 1, month: 12, day: p.day, hour: p.hour }; }
    var k = (cur.idx + 1) % 24;
    var ky = cur.year + (k === 0 ? 1 : 0);
    var nn = termOf(ky, k);
    next = { idx: k, name: nn.name, year: ky, month: Math.floor(k / 2) + 1, day: nn.day, hour: nn.hour };
    var daysToNext = Math.floor(toJd(next.year, next.month, next.day) - toJd(y, m, d));
    return { current: cur, next: next, daysToNext: daysToNext };
  }

  /** 一次查全 */
  function query(y, m, d, hour, minute) {
    var jd = toJd(y, m, d);
    var lunar = solarToLunar(y, m, d);
    var yg = yearGanzhi(y, m, d);
    var mg = monthGanzhi(y, m, d);
    var dg = dayGanzhi(jd);
    var tg = timeGanzhi(jd, hour, minute, dg);
    var jq = jieqiState(y, m, d);
    var week = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    var WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
    return {
      solar: { y: y, m: m, d: d, week: '星期' + WEEK_CN[week], jd: jd },
      lunar: lunar,
      pillars: { year: yg.text, month: mg.text, day: dg.text, time: tg ? tg.text : null },
      ganzhi: {
        year: yg, month: mg, day: dg, time: tg
      },
      shengxiao: yg.shengxiao,
      jieqi: jq,
      steps: [
        '儒略日 JD = ' + jd + '（' + y + '-' + m + '-' + d + ' 当天正午）',
        '日柱下标 = (JD + ' + D.dayGzOffset + ') mod 60 = ' + dg.index + ' → ' + dg.text,
        '立春在 ' + yg.year + ' 年 2 月 ' + termOf(y, 2).day + ' 日 ' + pad2(termOf(y, 2).hour) + ' 时 → 年柱用 ' + yg.year + ' 年 = ' + yg.text + '，生肖' + yg.shengxiao,
        '所属节 = ' + mg.term + '（' + mg.termMonth + '月' + mg.termDay + '日起）→ 月支' + mg.zhi + '；' + yg.year + ' 年干' + yg.gan + ' 起五虎遁 → 月柱 ' + mg.text,
        '农历：' + lunar.lunarYear + ' 年正月初一起算第 ' + lunar.offsetInYear + ' 天 → ' + lunar.text,
        '节气：' + jq.current.name + '（' + jq.current.month + '/' + jq.current.day + '）起，' + jq.daysToNext + ' 天后 ' + jq.next.name + '（' + jq.next.month + '/' + jq.next.day + '）'
      ]
    };
  }

  global.CalendarCore = {
    query: query, solarToLunar: solarToLunar, dayGanzhi: dayGanzhi, yearGanzhi: yearGanzhi,
    monthGanzhi: monthGanzhi, timeGanzhi: timeGanzhi, jieqiState: jieqiState, toJd: toJd,
    range: { from: D.from, to: D.to, minText: RANGE.minText, maxText: RANGE.maxText }
  };
})(typeof window === 'undefined' ? globalThis : window);
