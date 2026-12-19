# Garderoba

Prototip de garderobă digitală pentru iPhone (aplicație web, fără server).

- `docs/`: aplicația, exact ce se publică pe GitHub Pages
- `assets/`: imaginile originale, la rezoluție mare; versiunile optimizate ajung în `docs/images/`
- `assets/inspiration/`: capturi de inspirație
- `DESIGN.md`: regulile de design (de adăugat)
- `tools/serve.py`: serverul local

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

## Înainte de publicare

```bash
python3 tools/stamp.py
```

Actualizează versiunile fișierelor din `index.html`, ca telefonul să nu amestece cod vechi cu cod nou.
