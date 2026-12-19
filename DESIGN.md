# Design: Garderoba

Paleta „Roz pudrat”. Doar mod luminos. Stil: revistă de modă, calm, aerisit.

## Culori
| Token | Valoare | Folosire |
|---|---|---|
| `--bg` | `#FAF3F1` | fundalul paginii |
| `--card` | `#FFFFFF` | carduri, suprafețe |
| `--soft` | `#EBD3D2` | suprafețe secundare, element activ |
| `--accent` | `#9B5163` | butonul principal, starea activă |
| `--text` | `#3B2A2E` | titluri și text |
| `--muted` | `#745A60` | text secundar |

Un singur buton `--accent` pe ecran. Hainele sunt vedeta: fundalul din spatele lor e alb sau `--bg`.

## Fonturi
- Titluri: **Cormorant Garamond** 500, 34 px (ecran), 26 px (secțiune)
- Text: **DM Sans** 400 și 500, 16 px; etichete 12–13 px
- Găzduite local în `docs/fonts`, ca să meargă și fără internet

## Forme și spații
- Spațieri: 4, 8, 12, 16, 24, 32 px; marginea ecranului 20 px
- Colțuri: 20 px la carduri, complet rotunde la butoane și etichete
- Umbră: `0 8px 24px rgba(59, 42, 46, .08)`
- Zonă de atingere: minimum 44 × 44 px

## Componente
- **Bara de jos:** plutitoare, sticlă mată (blur 20 px), 4 butoane cu iconiță și text
- **Etichete pe dulap:** pastilă albă semitransparentă, text `--text`
- **Dulap:** hainele stau pe alb, câte trei pe rând, ca într-un catalog: drepte, fără umeraș, egale și centrate,
  oricum ar fi făcută poza
- **Aspect nou:** la adăugare, cutele și umbrele din poză se netezesc singure, în telefon; imprimeurile, cusăturile și
  fermoarele rămân. Butonul „Călcată” de pe haină arată din nou poza originală
- **Ținută:** pe manechin sau în colaj (hainele la mijloc, geaca alături, pantofii și accesoriile în jur)
- **Taburi:** pastile; cel activ are fundal `--accent` și text alb

## Mișcare
- Apăsare: scalare la 0.97, 150 ms
- Schimbare de ecran: 260 ms
- Ușile dulapului: în jur de 1 secundă, se sar la atingere
- `prefers-reduced-motion`: fără animații
