// Wikipedia sitelinks (language editions) of the World Heritage Sites, from data/interim/culture/points_whs.parquet.
// Fallback fame ranking until wonders.json carries `sitelinks` itself (used to order wonders: Taj Mahal first).
export const WHS_SITELINKS: Record<string, number> = {"Q9141":186,"Q66485":146,"Q5725":99,"Q203197":88,"Q179046":86,"Q184427":83,"Q4527":83,"Q5724":81,"Q171857":78,"Q192764":77,"Q9213":77,"Q45957":76,"Q189616":76,"Q156093":75,"Q216243":72,"Q26732":71,"Q4513":70,"Q189648":70,"Q970717":68,"Q272153":64,"Q305044":61,"Q324394":61,"Q1075023":60,"Q331603":59,"Q2211959":59,"Q532440":58,"Q235878":57,"Q649384":57,"Q752091":56,"Q394443":56,"Q235884":56,"Q181123":55,"Q799893":52,"Q506511":51,"Q817250":49,"Q155188":48,"Q508634":48,"Q4528":48,"Q9468":47,"Q10428494":46,"Q695229":46,"Q375634":45,"Q7293002":45,"Q55619850":43,"Q1026431":43,"Q2605019":42,"Q844427":42,"Q45690":40,"Q1544213":39,"Q3380656":34,"Q1074330":33,"Q422941":31,"Q167298":31,"Q16942531":28,"Q3522747":27,"Q6735332":23,"Q66023123":22,"Q134720951":20,"Q15726428":20,"Q15839097":18,"Q5472448":15,"Q155727":3,"Q15240737":3,"Q42725548":3,"Q10332177":2,"Q15830652":0};

/** fame of a wonder: its own `sitelinks`, else the WHS table, else "Wikipedia language editions: N" in its metric */
export function wonderFame(w: { sitelinks?: unknown; wikidata?: unknown; metric?: unknown }): number {
  if (typeof w.sitelinks === 'number') return w.sitelinks;
  if (typeof w.wikidata === 'string' && WHS_SITELINKS[w.wikidata] != null) return WHS_SITELINKS[w.wikidata];
  const m = /language editions:\s*(\d+)/i.exec(String(w.metric ?? ''));
  return m ? +m[1] : 0;
}
