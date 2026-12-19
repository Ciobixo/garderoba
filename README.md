# Garderoba

Prototip de garderobă digitală pentru iPhone (aplicație web, fără server).

- `docs/`: aplicația, exact ce se publică pe GitHub Pages
- `assets/`: imaginile originale, la rezoluție mare; versiunile optimizate ajung în `docs/images/`
- `assets/inspiration/`: capturi de inspirație
- `DESIGN.md`: regulile de design (de adăugat)
- `tools/serve.py`: serverul local
- `tools/blender/`: formele hainelor și manechinul, făcute o singură dată pe Mac

## Rulare locală

```bash
python3 tools/serve.py
```

Pe Mac: <http://localhost:8780>. Pe iPhone, în aceeași rețea Wi-Fi: `http://<IP-ul Mac-ului>:8780`
(IP-ul îl afli cu `ipconfig getifaddr en0`).

## Teste

```bash
node --test "tests/*.test.js"
```

## Copia de siguranță

„Setări → Exportă tot” face un `.zip` cu `garderoba.json` (toate datele) și pozele, în `haine/` și `tinute/`.
Importul adaugă doar ce lipsește de pe telefon și nu șterge nimic. Aplicația citește doar arhivele făcute de ea:
un fișier dezarhivat și arhivat din nou poate fi refuzat.

## Înainte de publicare

```bash
python3 tools/stamp.py
```

Actualizează versiunile fișierelor din `index.html` și lista din `sw.js`, ca telefonul să nu amestece cod vechi
cu cod nou. Fără acest pas, telefonul nu află că există o versiune nouă.

Aplicația instalată pornește din memoria telefonului și descarcă versiunea nouă în fundal; ea apare la următoarea
pornire. La fel și pe `localhost`: după o modificare, rulează `stamp.py` și reîncarcă pagina de două ori.

## Iconița și ecranul de pornire

```bash
swift tools/images.swift
```

Se rulează doar după o schimbare în `assets/app-icon.svg` sau la ușile dulapului.

## Forme de haine noi (opțional, doar pe Mac)

Telefonul nu rulează Blender: primește doar imaginile gata făcute din `docs/drape/` și așază poza peste ele.

```bash
blender --background --factory-startup --python-exit-code 1 --python tools/blender/make.py -- tshirt DOSAR
blender --background --factory-startup --python-exit-code 1 --python tools/blender/make.py -- jeans DOSAR
blender --background --factory-startup --python-exit-code 1 --python tools/blender/make.py -- sweater DOSAR
blender --background --factory-startup --python-exit-code 1 --python tools/blender/make.py -- jacket DOSAR
blender --background --factory-startup --python-exit-code 1 --python tools/blender/pack.py -- DOSAR docs
```

Colțurile tiparelor din
`garments.py` și `trousers.py` trebuie să fie aceleași cu cele din `docs/js/landmarks.js`, iar cele din
`uppers.py` cu cele din `docs/js/uppers.js`.
