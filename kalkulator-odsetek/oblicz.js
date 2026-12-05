// Silnik obliczeń: dni wolne, stopy w okresach, odsetki.
(function (g) {
  const DANE = (typeof module !== "undefined" && module.exports) ? require("./dane.js") : g.DANE;
  const DZIEN = 86400000;

  // --- daty jako numer dnia (UTC) ---
  function dn(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) throw new Error("Nieprawidłowa data: " + s);
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(t);
    if (d.getUTCMonth() !== +m[2] - 1) throw new Error("Nieprawidłowa data: " + s);
    return t / DZIEN;
  }
  function iso(n) { return new Date(n * DZIEN).toISOString().slice(0, 10); }
  function pl(n) { const s = iso(n); return s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4); }
  const DNI_TYG = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
  function dzienTyg(n) { return DNI_TYG[new Date(n * DZIEN).getUTCDay()]; }
  function rokDnia(n) { return new Date(n * DZIEN).getUTCFullYear(); }

  // --- dni ustawowo wolne od pracy (ustawa z 18.01.1951) ---
  function wielkanoc(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), gg = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - gg + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mies = Math.floor((h + l - 7 * m + 114) / 31), dz = ((h + l - 7 * m + 114) % 31) + 1;
    return Date.UTC(y, mies - 1, dz) / DZIEN;
  }
  function swieto(n) {
    const y = rokDnia(n), s = iso(n).slice(5);
    const stale = {
      "01-01": "Nowy Rok", "05-01": "Święto Pracy", "05-03": "Święto Konstytucji 3 Maja",
      "08-15": "Wniebowzięcie NMP", "11-01": "Wszystkich Świętych", "11-11": "Narodowe Święto Niepodległości",
      "12-25": "Boże Narodzenie (1. dzień)", "12-26": "Boże Narodzenie (2. dzień)"
    };
    if (stale[s]) return stale[s];
    if (s === "01-06" && y >= 2011) return "Święto Trzech Króli";
    if (s === "12-24" && y >= 2025) return "Wigilia Bożego Narodzenia";
    const w = wielkanoc(y);
    if (n === w) return "Wielkanoc";
    if (n === w + 1) return "Poniedziałek Wielkanocny";
    if (n === w + 49) return "Zielone Świątki";
    if (n === w + 60) return "Boże Ciało";
    return null;
  }
  // Dlaczego dzień nie jest roboczy w rozumieniu art. 115 KC (null = roboczy)
  function powodWolnego(n) {
    const wd = new Date(n * DZIEN).getUTCDay();
    const sw = swieto(n);
    if (sw) return sw;
    if (wd === 0) return "niedziela";
    if (wd === 6) return "sobota";
    return null;
  }
  // Art. 115 KC: termin przypadający na sobotę lub dzień wolny upływa następnego dnia roboczego
  function przesunTermin(n) {
    const powody = [];
    let x = n;
    let p;
    while ((p = powodWolnego(x)) !== null) { powody.push(pl(x) + " – " + p); x++; }
    return { dzien: x, powody };
  }

  // --- stopy ---
  const RODZAJE = {
    opoznienie: { nazwa: "Odsetki ustawowe za opóźnienie (art. 481 § 2 KC)", marza: 5.5 },
    kapitalowe: { nazwa: "Odsetki ustawowe – kapitałowe (art. 359 § 2 KC)", marza: 3.5 },
    handlowe: { nazwa: "Odsetki za opóźnienie w transakcjach handlowych (art. 4 pkt 3 ustawy)" }
  };
  const START_2016 = dn("2016-01-01");
  const START_2020 = dn("2020-01-01");

  function refNaDzien(n) {
    let r = null;
    for (const [od, v] of DANE.stopaReferencyjna) if (dn(od) <= n) r = v;
    return r;
  }
  // Zwraca listę punktów zmian [dzień, stopa, opis] dla rodzaju odsetek
  function punktyZmian(rodzaj, opcje) {
    const pkt = [];
    if (rodzaj === "opoznienie" || rodzaj === "kapitalowe") {
      for (const [od, v] of DANE.ustawowePrzed2016) pkt.push([dn(od), v, "odsetki ustawowe (rozporządzenie RM)"]);
      const m = RODZAJE[rodzaj].marza;
      pkt.push([START_2016, round4(refNaDzien(START_2016) + m), "st. ref. " + fmtProc(refNaDzien(START_2016)) + " + " + fmtProc(m)]);
      for (const [od, v] of DANE.stopaReferencyjna) {
        const d = dn(od);
        if (d > START_2016) pkt.push([d, round4(v + m), "st. ref. " + fmtProc(v) + " + " + fmtProc(m)]);
      }
    } else if (rodzaj === "handlowe") {
      const ostatni = DANE.stopaReferencyjna[DANE.stopaReferencyjna.length - 1][0];
      const koniecRok = Math.max(rokDnia(dn(ostatni)), rokDnia(dn(DANE.stanNa))) ;
      for (let y = 2016; y <= koniecRok; y++) {
        for (const mies of ["01", "07"]) {
          const d = dn(y + "-" + mies + "-01");
          if (d > dn(DANE.stanNa)) continue;
          const ref = refNaDzien(d);
          const m = (d < START_2020 || opcje.handloweOsiem) ? 8 : 10;
          pkt.push([d, round4(ref + m), "st. ref. z 1." + mies + "." + y + " " + fmtProc(ref) + " + " + fmtProc(m)]);
        }
      }
    } else throw new Error("Nieznany rodzaj odsetek");
    return pkt;
  }
  function round4(x) { return Math.round(x * 10000) / 10000; }
  function fmtProc(x) { return x.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%"; }

  // --- kwoty w groszach (BigInt), zaokrąglenie połówkowe w górę ---
  function naGrosze(tekst) {
    const t = String(tekst).replace(/\s| /g, "").replace(/zł$/i, "").replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error("Nieprawidłowa kwota: " + tekst);
    const [z, gr = ""] = t.split(".");
    return BigInt(z) * 100n + BigInt((gr + "00").slice(0, 2));
  }
  function odsetkiGrosze(kapGr, stopa, dni, podstawa) {
    const bp = BigInt(Math.round(stopa * 10000)); // stopa w 1/10000 %
    const licznik = kapGr * bp * BigInt(dni);
    const mian = 1000000n * BigInt(podstawa); // 100 (%) * 10000
    return (licznik * 2n + mian) / (mian * 2n);
  }
  function zl(gr) {
    const neg = gr < 0n; if (neg) gr = -gr;
    const z = (gr / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    const g2 = (gr % 100n).toString().padStart(2, "0");
    return (neg ? "-" : "") + z + "," + g2 + " zł";
  }

  // --- obliczenie dla jednej należności ---
  // poz: {opis, kwota, termin(ISO)}, opcje: {rodzaj, koniec(ISO), art115, rok:'365'|'rzeczywisty', handloweOsiem}
  function obliczPozycje(poz, opcje) {
    const kap = naGrosze(poz.kwota);
    const terminOryg = dn(poz.termin);
    let termin = terminOryg, przesuniecie = null;
    if (opcje.art115) {
      const p = przesunTermin(terminOryg);
      if (p.dzien !== terminOryg) { termin = p.dzien; przesuniecie = p.powody; }
    }
    const od = termin + 1;
    const doDnia = dn(opcje.koniec);
    const wynik = {
      opis: poz.opis || "", kapital: kap, terminOryg, termin, przesuniecie, od, do: doDnia,
      wiersze: [], odsetki: 0n, dni: 0, uwagi: []
    };
    if (doDnia < od) { wynik.uwagi.push("Brak opóźnienia: data końcowa nie jest późniejsza niż termin wymagalności."); return wynik; }

    const pkt = punktyZmian(opcje.rodzaj, opcje);
    if (od < pkt[0][0]) throw new Error("Brak danych o stopach dla okresu przed " + pl(pkt[0][0]) + " (" + (opcje.rodzaj === "handlowe" ? "odsetki handlowe liczone są tu od 1.01.2016 r." : "najstarsza stopa w tabeli") + ").");
    if (doDnia > dn(DANE.stanNa)) wynik.uwagi.push("Okres po " + pl(dn(DANE.stanNa)) + " liczony według ostatniej znanej stopy – wbudowane dane są aktualne na ten dzień.");

    // granice okresów: zmiany stóp + (opcjonalnie) początki lat
    const granice = new Set();
    for (const [d] of pkt) if (d > od && d <= doDnia) granice.add(d);
    if (opcje.rok === "rzeczywisty") for (let y = rokDnia(od) + 1; y <= rokDnia(doDnia); y++) granice.add(Date.UTC(y, 0, 1) / DZIEN);
    const starty = [od, ...[...granice].sort((a, b) => a - b)];
    for (let i = 0; i < starty.length; i++) {
      const s = starty[i];
      const e = i + 1 < starty.length ? starty[i + 1] - 1 : doDnia;
      let st = null;
      for (const p of pkt) if (p[0] <= s) st = p;
      const dni = e - s + 1;
      const podstawa = opcje.rok === "rzeczywisty" ? (isLeap(rokDnia(s)) ? 366 : 365) : 365;
      const ods = odsetkiGrosze(kap, st[1], dni, podstawa);
      wynik.wiersze.push({ od: s, do: e, dni, stopa: st[1], podstawaStopy: st[2], podstawa, odsetki: ods });
      wynik.odsetki += ods; wynik.dni += dni;
    }
    return wynik;
  }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  function oblicz(pozycje, opcje) {
    const wyniki = pozycje.map(p => obliczPozycje(p, opcje));
    const kapital = wyniki.reduce((a, w) => a + w.kapital, 0n);
    const odsetki = wyniki.reduce((a, w) => a + w.odsetki, 0n);
    return { wyniki, kapital, odsetki, razem: kapital + odsetki };
  }

  // Tabela stóp do podglądu: [od, do, stopa, opis]
  function tabelaStop(rodzaj, opcje) {
    const pkt = punktyZmian(rodzaj, opcje || {});
    return pkt.map((p, i) => ({ od: p[0], do: i + 1 < pkt.length ? pkt[i + 1][0] - 1 : null, stopa: p[1], opis: p[2] })).reverse();
  }

  const API = { dn, iso, pl, dzienTyg, swieto, powodWolnego, przesunTermin, naGrosze, odsetkiGrosze, zl, fmtProc,
    oblicz, obliczPozycje, tabelaStop, RODZAJE, DANE };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else g.Odsetki = API;
})(this);
