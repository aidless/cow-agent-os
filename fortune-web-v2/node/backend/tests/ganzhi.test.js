"use strict";
// 干支基础函数单测(纯函数,无 DB/网络依赖)。
// 依据:yiqi-core/ganzhi.js 的算法注释与十神表;锚点年份取公认干支年:
// 1984 甲子、2024 甲辰;1900-01-01 己丑为该文件自述基准日。
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  TIANGAN,
  DIZHI,
  getTiangan,
  getDizhi,
  getTianganIndex,
  getDizhiIndex,
  getYearGanZhi,
  getDayGanZhi,
  getHourGanZhi,
  getShiShen,
} = require("../engines/yiqi-core/ganzhi");

test("干支常量长度:天干 10、地支 12", () => {
  assert.equal(TIANGAN.length, 10);
  assert.equal(DIZHI.length, 12);
});

test("干支序号互逆(含越界取模与非法字符)", () => {
  assert.equal(getTiangan(0), "甲");
  assert.equal(getTiangan(10), "甲"); // 取模回绕
  assert.equal(getTiangan(11), "乙");
  assert.equal(getDizhi(12), "子");
  assert.equal(getTianganIndex("癸"), 9);
  assert.equal(getDizhiIndex("亥"), 11);
  assert.equal(getDizhiIndex("X"), -1);
});

test("年干支:1984 甲子、2024 甲辰", () => {
  assert.deepEqual(getYearGanZhi(1984), { gan: "甲", zhi: "子" });
  assert.deepEqual(getYearGanZhi(2024), { gan: "甲", zhi: "辰" });
});

test("日干支:1900-01-01 己丑(基准日),次日顺延一位", () => {
  assert.deepEqual(getDayGanZhi(1900, 1, 1), { gan: "己", zhi: "丑" });
  assert.deepEqual(getDayGanZhi(1900, 1, 2), { gan: "庚", zhi: "寅" });
});

test("日干支连续性:跨月相邻两天干支各进一位", () => {
  const a = getDayGanZhi(2024, 2, 29);
  const b = getDayGanZhi(2024, 3, 1);
  assert.equal((getTianganIndex(b.gan) - getTianganIndex(a.gan) + 10) % 10, 1);
  assert.equal((getDizhiIndex(b.zhi) - getDizhiIndex(a.zhi) + 12) % 12, 1);
});

test("时干支:五鼠遁(甲日起甲子、乙日起丙子)", () => {
  assert.deepEqual(getHourGanZhi("甲", 0), { gan: "甲", zhi: "子" });
  assert.deepEqual(getHourGanZhi("乙", 0), { gan: "丙", zhi: "子" });
  assert.deepEqual(getHourGanZhi("甲", 12), { gan: "庚", zhi: "午" });
});

test("十神:以日干甲为例比肩/劫财/七杀", () => {
  assert.equal(getShiShen("甲", "甲"), "比肩");
  assert.equal(getShiShen("甲", "乙"), "劫财");
  assert.equal(getShiShen("甲", "庚"), "七杀");
});
