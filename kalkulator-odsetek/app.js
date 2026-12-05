(function () {
  const O = window.Odsetki;
  const $ = id => document.getElementById(id);
  const dzis = new Date();
  const dzisIso = new Date(dzis.getTime() - dzis.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  // --- zakładki ---
  document.querySelectorAll(".zakladka").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".zakladka").forEach(x => x.classList.toggle("aktywna", x === b));
    $("widok-kalkulator").hidden = b.dataset.widok !== "kalkulator";
    $("widok-stopy").hidden = b.dataset.widok !== "stopy";
    if (b.dataset.widok === "stopy") pokazStopy();
  }));

  // --- stan: sprawy z historią wyliczeń (localStorage) ---
  const KLUCZ = "kalkulator-odsetek-sprawy";
  const noweId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const domyslneOpcje = () => ({ rodzaj: "opoznienie", koniec: dzisIso, art115: true, rok: "365", handloweOsiem: false });
  const nowaSprawa = nazwa => ({ id: noweId(), nazwa: nazwa || "", utworzono: new Date().toISOString(), opcje: domyslneOpcje(), pozycje: [{}], historia: [] });
  let stan;
  function wczytajStan() {
    try { stan = JSON.parse(localStorage.getItem(KLUCZ)); } catch (e) { stan = null; }
    if (!stan || !Array.isArray(stan.sprawy) || !stan.sprawy.length) {
      stan = { sprawy: [nowaSprawa("Moja sprawa")], aktywna: null };
      try { // przeniesienie danych z wersji 1.0
        const stary = JSON.parse(localStorage.getItem("kalkulator-odsetek"));
        if (stary && stary.pozycje) { stan.sprawy[0].pozycje = stary.pozycje; Object.assign(stan.sprawy[0].opcje, stary.opcje || {}); }
      } catch (e) {}
    }
    if (!stan.sprawy.some(s => s.id === stan.aktywna)) stan.aktywna = stan.sprawy[0].id;
  }
  function zapiszStan() {
    try { localStorage.setItem(KLUCZ, JSON.stringify(stan)); }
    catch (e) { blad("Nie udało się zapisać danych na dysku: " + e.message); }
  }
  const sprawa = () => stan.sprawy.find(s => s.id === stan.aktywna);

  // --- lista spraw ---
  function nazwaWyswietlana(s) { return s.nazwa || "(bez nazwy)"; }
  function rysujListe() {
    const q = $("szukaj-sprawy").value.trim().toLowerCase();
    const ul = $("lista-spraw"); ul.innerHTML = "";
    stan.sprawy.filter(s => !q || nazwaWyswietlana(s).toLowerCase().includes(q)).forEach(s => {
      const li = document.createElement("li");
      li.className = s.id === stan.aktywna ? "aktywna" : "";
      const ost = s.historia[0];
      li.innerHTML = esc(nazwaWyswietlana(s)) + "<small>" + (ost ? "ostatnio: " + esc(dataCzas(ost.kiedy)) + " · " + s.historia.length + " wyl." : "brak wyliczeń") + "</small>";
      li.addEventListener("click", () => { zapiszFormularz(); stan.aktywna = s.id; zapiszStan(); pokazSprawe(); });
      ul.appendChild(li);
    });
  }
  $("szukaj-sprawy").addEventListener("input", rysujListe);
  $("dodaj-sprawe").addEventListener("click", () => {
    zapiszFormularz();
    const s = nowaSprawa("Sprawa " + (stan.sprawy.length + 1));
    stan.sprawy.unshift(s); stan.aktywna = s.id; zapiszStan(); pokazSprawe();
    $("nazwa-sprawy").select();
  });
  $("usun-sprawe").addEventListener("click", () => {
    const s = sprawa();
    const b = $("usun-sprawe");
    if (b.dataset.potwierdz !== "1") { // dwuetapowe potwierdzenie bez okien dialogowych
      b.dataset.potwierdz = "1"; b.textContent = "Kliknij ponownie, aby usunąć";
      setTimeout(() => { b.dataset.potwierdz = ""; b.textContent = "Usuń sprawę"; }, 3000);
      return;
    }
    b.dataset.potwierdz = ""; b.textContent = "Usuń sprawę";
    stan.sprawy = stan.sprawy.filter(x => x.id !== s.id);
    if (!stan.sprawy.length) stan.sprawy.push(nowaSprawa("Moja sprawa"));
    stan.aktywna = stan.sprawy[0].id; zapiszStan(); pokazSprawe();
  });
  $("nazwa-sprawy").addEventListener("input", () => { sprawa().nazwa = $("nazwa-sprawy").value; zapiszStan(); rysujListe(); });

  // --- formularz aktywnej sprawy ---
  function pokazSprawe() {
    const s = sprawa();
    blad(""); $("wynik").hidden = true; ostatni = null;
    $("nazwa-sprawy").value = s.nazwa;
    const o = Object.assign(domyslneOpcje(), s.opcje);
    $("rodzaj").value = o.rodzaj; $("koniec").value = o.koniec || dzisIso; $("art115").checked = o.art115 !== false;
    $("rok").value = o.rok; $("handloweOsiem").checked = !!o.handloweOsiem;
    $("pozycje").innerHTML = "";
    (s.pozycje && s.pozycje.length ? s.pozycje : [{}]).forEach(dodajWiersz);
    przelaczHandlowe(); rysujListe(); rysujHistorie();
  }
  function zapiszFormularz() {
    const s = sprawa(); if (!s) return;
    s.pozycje = pozycje(); s.opcje = opcje(); zapiszStan();
  }

  // --- należności ---
  function dodajWiersz(p) {
    p = p || {};
    const tr = document.createElement("tr");
    tr.innerHTML = '<td class="lp"></td>' +
      '<td><input class="opis" placeholder="np. FV 12/2025"></td>' +
      '<td><input class="kwota" inputmode="decimal" placeholder="0,00" style="text-align:right"></td>' +
      '<td><input class="termin" type="date"></td>' +
      '<td><button class="usun" title="Usuń">×</button></td>';
    tr.querySelector(".opis").value = p.opis || "";
    tr.querySelector(".kwota").value = p.kwota || "";
    tr.querySelector(".termin").value = p.termin || "";
    tr.querySelector(".usun").addEventListener("click", () => {
      if ($("pozycje").children.length > 1) tr.remove(); else tr.querySelectorAll("input").forEach(i => i.value = "");
      numeruj(); zapiszFormularz();
    });
    tr.addEventListener("input", zapiszFormularz);
    tr.addEventListener("keydown", e => { if (e.key === "Enter") oblicz(); });
    $("pozycje").appendChild(tr);
    numeruj();
    return tr;
  }
  function numeruj() { [...$("pozycje").children].forEach((tr, i) => tr.querySelector(".lp").textContent = i + 1); }
  function pozycje() {
    return [...$("pozycje").children].map(tr => ({
      opis: tr.querySelector(".opis").value.trim(),
      kwota: tr.querySelector(".kwota").value.trim(),
      termin: tr.querySelector(".termin").value
    }));
  }
  function opcje() {
    return {
      rodzaj: $("rodzaj").value, koniec: $("koniec").value, art115: $("art115").checked,
      rok: $("rok").value, handloweOsiem: $("handloweOsiem").checked
    };
  }
  function przelaczHandlowe() { $("opcja-handlowe").hidden = $("rodzaj").value !== "handlowe"; }
  ["rodzaj", "koniec", "art115", "rok", "handloweOsiem"].forEach(id => $(id).addEventListener("change", () => { przelaczHandlowe(); zapiszFormularz(); }));
  $("dodaj").addEventListener("click", () => { dodajWiersz().querySelector(".opis").focus(); zapiszFormularz(); });

  // --- historia wyliczeń ---
  function dataCzas(isoStr) {
    const d = new Date(isoStr);
    return d.toLocaleDateString("pl-PL") + " " + d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  }
  const KROTKO = { opoznienie: "za opóźnienie", kapitalowe: "kapitałowe", handlowe: "handlowe" };
  function rysujHistorie(wybranyId) {
    const h = sprawa().historia;
    $("historia-pusta").hidden = h.length > 0; $("historia-tabela").hidden = !h.length;
    $("historia").innerHTML = "";
    h.forEach(w => {
      const tr = document.createElement("tr");
      if (w.id === wybranyId) tr.className = "wybrany";
      tr.innerHTML = "<td>" + esc(dataCzas(w.kiedy)) + "</td><td>" + esc(KROTKO[w.opcje.rodzaj] + (w.opcje.rodzaj === "handlowe" ? (w.opcje.handloweOsiem ? " (+8)" : " (+10)") : "")) +
        "</td><td>" + O.pl(O.dn(w.opcje.koniec)) + '</td><td class="l">' + w.pozycje.length + '</td><td class="l">' + O.zl(BigInt(w.kapital)) +
        '</td><td class="l">' + O.zl(BigInt(w.odsetki)) + '</td><td class="l"><b>' + O.zl(BigInt(w.razem)) + "</b></td>" +
        '<td class="l"><button class="drugorzedny maly pokaz">Pokaż</button> <button class="usun" title="Usuń z historii">×</button></td>';
      tr.querySelector(".pokaz").addEventListener("click", () => {
        const s = sprawa();
        s.opcje = Object.assign({}, w.opcje); s.pozycje = w.pozycje.map(p => Object.assign({}, p)); zapiszStan();
        pokazSprawe();
        oblicz({ bezZapisu: true, wpis: w });
        rysujHistorie(w.id);
      });
      tr.querySelector(".usun").addEventListener("click", () => {
        sprawa().historia = sprawa().historia.filter(x => x.id !== w.id); zapiszStan(); rysujHistorie(); rysujListe();
      });
      $("historia").appendChild(tr);
    });
  }
  function dodajDoHistorii(p, o, r) {
    const s = sprawa();
    const wpis = { id: noweId(), kiedy: new Date().toISOString(), opcje: Object.assign({}, o), pozycje: p.map(x => Object.assign({}, x)),
      kapital: r.kapital.toString(), odsetki: r.odsetki.toString(), razem: r.razem.toString() };
    const ost = s.historia[0];
    if (ost && JSON.stringify([ost.opcje, ost.pozycje]) === JSON.stringify([wpis.opcje, wpis.pozycje])) {
      ost.kiedy = wpis.kiedy; ost.kapital = wpis.kapital; ost.odsetki = wpis.odsetki; ost.razem = wpis.razem; // to samo wyliczenie – tylko odśwież czas
    } else s.historia.unshift(wpis);
    zapiszStan(); rysujHistorie(s.historia[0].id); rysujListe();
  }

  // --- obliczenie ---
  let ostatni = null;
  function blad(t) { $("blad").textContent = t; $("blad").hidden = !t; }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const proc = x => x.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

  function oblicz(tryb) {
    tryb = tryb && tryb.bezZapisu ? tryb : {};
    blad("");
    const o = opcje();
    const p = pozycje().filter(x => x.kwota || x.termin || x.opis);
    if (!o.koniec) return blad("Podaj datę, do której liczyć odsetki.");
    if (!p.length) return blad("Dodaj co najmniej jedną należność.");
    for (let i = 0; i < p.length; i++) {
      if (!p[i].kwota) return blad("Pozycja " + (i + 1) + ": podaj kwotę.");
      if (!p[i].termin) return blad("Pozycja " + (i + 1) + ": podaj termin wymagalności.");
    }
    let r;
    try { r = O.oblicz(p, o); } catch (e) { $("wynik").hidden = true; return blad(e.message); }
    ostatni = { r, o };
    zapiszFormularz();
    if (!tryb.bezZapisu) dodajDoHistorii(p, o, r);
    $("tytul-wyniku").textContent = "Wynik obliczenia" + (tryb.wpis ? " z " + dataCzas(tryb.wpis.kiedy) : "");
    pokazWynik(r, o);
  }
  $("oblicz").addEventListener("click", () => oblicz());

  function nazwaRodzaju(o) {
    let n = O.RODZAJE[o.rodzaj].nazwa;
    if (o.rodzaj === "handlowe") n += o.handloweOsiem ? ", st. ref. + 8 pkt proc." : ", st. ref. + 10 pkt proc. (do 2019 r. + 8)";
    return n;
  }

  function pokazWynik(r, o) {
    $("parametry").textContent = "Sprawa: " + nazwaWyswietlana(sprawa()) + ". " + nazwaRodzaju(o) + ". Odsetki do dnia " + O.pl(O.dn(o.koniec)) +
      " włącznie. Rok = " + (o.rok === "365" ? "365 dni" : "rzeczywista liczba dni") + ".";
    let html = "";
    r.wyniki.forEach((w, i) => {
      html += "<h3>" + (r.wyniki.length > 1 ? (i + 1) + ". " : "") + esc(w.opis || "Należność") + " – " + O.zl(w.kapital) + "</h3>";
      let info = "Termin wymagalności: " + O.pl(w.terminOryg) + " (" + O.dzienTyg(w.terminOryg) + ")";
      if (w.przesuniecie) info += " → przesunięty na " + O.pl(w.termin) + " (" + O.dzienTyg(w.termin) + ") na podstawie art. 115 KC; dni wolne: " + w.przesuniecie.join("; ");
      info += ". Odsetki od " + O.pl(w.od) + ".";
      html += '<p class="info">' + esc(info) + "</p>";
      w.uwagi.forEach(u => html += '<p class="uwaga">' + esc(u) + "</p>");
      if (!w.wiersze.length) return;
      html += '<div class="przewijana"><table class="dane"><thead><tr><th>Od</th><th>Do</th><th class="l">Dni</th><th class="l">Stopa roczna</th><th>Podstawa stopy</th><th class="l">Kapitał</th><th class="l">Odsetki</th><th class="l">Kapitał z odsetkami<br><small>narastająco</small></th></tr></thead><tbody>';
      let narast = w.kapital;
      w.wiersze.forEach(x => {
        narast += x.odsetki;
        html += "<tr><td>" + O.pl(x.od) + "</td><td>" + O.pl(x.do) + '</td><td class="l">' + x.dni + '</td><td class="l">' + proc(x.stopa) +
          (o.rok === "rzeczywisty" ? " / " + x.podstawa : "") + "</td><td>" + esc(x.podstawaStopy) + '</td><td class="l">' + O.zl(w.kapital) + '</td><td class="l">' + O.zl(x.odsetki) + '</td><td class="l">' + O.zl(narast) + "</td></tr>";
      });
      html += '<tr class="suma"><td colspan="2">Razem</td><td class="l">' + w.dni + '</td><td colspan="3"></td><td class="l">' + O.zl(w.odsetki) + '</td><td class="l">' + O.zl(w.kapital + w.odsetki) + "</td></tr></tbody></table></div>";
    });
    $("tabele").innerHTML = html;
    let zest = "";
    if (r.wyniki.length > 1) {
      zest = "<tr><th>Należność</th><th class='l'>Kapitał</th><th class='l'>Odsetki</th><th class='l'>Kapitał z odsetkami</th></tr>" +
        r.wyniki.map((w, i) => "<tr><td>" + (i + 1) + ". " + esc(w.opis || "Należność") + "</td><td class='l'>" + O.zl(w.kapital) + "</td><td class='l'>" + O.zl(w.odsetki) +
          "</td><td class='l'><b>" + O.zl(w.kapital + w.odsetki) + "</b></td></tr>").join("") +
        "<tr class='suma'><td>Razem</td><td class='l'>" + O.zl(r.kapital) + "</td><td class='l'>" + O.zl(r.odsetki) + "</td><td class='l'>" + O.zl(r.razem) + "</td></tr>";
    }
    $("zestawienie").innerHTML = zest; $("zestawienie").hidden = !zest;
    $("podsumowanie").innerHTML =
      "<tr><td>Kapitał łącznie</td><td class='l'>" + O.zl(r.kapital) + "</td></tr>" +
      "<tr><td>Odsetki łącznie</td><td class='l'>" + O.zl(r.odsetki) + "</td></tr>" +
      "<tr class='razem'><td>Kapitał z odsetkami</td><td class='l'>" + O.zl(r.razem) + "</td></tr>";
    $("przypis").textContent = "Odsetki w każdym okresie: kapitał × stopa × dni / " + (o.rok === "365" ? "365" : "liczba dni w roku") +
      ", zaokrąglone do grosza. Okresy odpowiadają zmianom stóp. Stopy aktualne na " + O.pl(O.dn(O.DANE.stanNa)) +
      ". Obliczenie pomocnicze – nie zastępuje weryfikacji.";
    $("wynik").hidden = false;
    $("wynik").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // --- kopiowanie (tekst z tabulatorami + HTML dla Worda/Excela) ---
  $("kopiuj").addEventListener("click", async () => {
    if (!ostatni) return;
    const { r, o } = ostatni;
    const liczba = gr => (Number(gr) / 100).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const wiersze = [["Sprawa: " + nazwaWyswietlana(sprawa())], [nazwaRodzaju(o) + ", do dnia " + O.pl(O.dn(o.koniec))], []];
    r.wyniki.forEach((w, i) => {
      wiersze.push([(i + 1) + ". " + (w.opis || "Należność"), "kapitał " + liczba(w.kapital) + " zł", "termin " + O.pl(w.terminOryg) + (w.przesuniecie ? " → " + O.pl(w.termin) : "")]);
      wiersze.push(["Od", "Do", "Dni", "Stopa", "Kapitał", "Odsetki", "Kapitał z odsetkami (narastająco)"]);
      let narast = w.kapital;
      w.wiersze.forEach(x => { narast += x.odsetki; wiersze.push([O.pl(x.od), O.pl(x.do), x.dni, proc(x.stopa), liczba(w.kapital), liczba(x.odsetki), liczba(narast)]); });
      wiersze.push(["Razem", "", w.dni, "", "", liczba(w.odsetki), liczba(w.kapital + w.odsetki)], []);
    });
    if (r.wyniki.length > 1) {
      wiersze.push(["Zestawienie należności", "Kapitał", "Odsetki", "Kapitał z odsetkami"]);
      r.wyniki.forEach((w, i) => wiersze.push([(i + 1) + ". " + (w.opis || "Należność"), liczba(w.kapital), liczba(w.odsetki), liczba(w.kapital + w.odsetki)]));
      wiersze.push([]);
    }
    wiersze.push(["Kapitał łącznie", liczba(r.kapital)], ["Odsetki łącznie", liczba(r.odsetki)], ["Kapitał z odsetkami", liczba(r.razem)]);
    const tekst = wiersze.map(w => w.join("\t")).join("\r\n");
    const htmlTab = "<table border='1' cellspacing='0' cellpadding='4'>" + wiersze.map(w => "<tr>" + w.map(c => "<td>" + esc(c) + "</td>").join("") + "</tr>").join("") + "</table>";
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "text/plain": new Blob([tekst], { type: "text/plain" }),
        "text/html": new Blob([htmlTab], { type: "text/html" })
      })]);
    } catch (e) {
      try { await navigator.clipboard.writeText(tekst); } catch (e2) { return blad("Nie udało się skopiować do schowka."); }
    }
    const b = $("kopiuj"), t = b.textContent; b.textContent = "Skopiowano ✓"; setTimeout(() => b.textContent = t, 1500);
  });
  $("drukuj").addEventListener("click", () => window.print());

  // --- tabela stóp ---
  function pokazStopy() {
    const v = $("stopy-rodzaj").value;
    const rodzaj = v === "handlowe8" ? "handlowe" : v;
    const t = O.tabelaStop(rodzaj, { handloweOsiem: v === "handlowe8" });
    $("stopy-info").textContent = (rodzaj === "handlowe"
      ? "Stopa obowiązuje przez całe półrocze i zależy od stopy referencyjnej NBP z 1 stycznia lub 1 lipca. Dane od 1.01.2016 r."
      : "Od 1.01.2016 r. stopa referencyjna NBP + " + (rodzaj === "opoznienie" ? "5,5" : "3,5") + " pkt proc.; wcześniej odsetki ustawowe z rozporządzeń Rady Ministrów.") +
      " Dane aktualne na " + O.pl(O.dn(O.DANE.stanNa)) + ".";
    $("stopy-tabela").innerHTML = t.map(x => "<tr><td>" + O.pl(x.od) + "</td><td>" + (x.do === null ? "nadal" : O.pl(x.do)) +
      '</td><td class="l">' + proc(x.stopa) + "</td><td>" + esc(x.opis) + "</td></tr>").join("");
  }
  $("stopy-rodzaj").addEventListener("change", pokazStopy);

  wczytajStan();
  pokazSprawe();
})();
