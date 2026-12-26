# Čtenářská výzva

Malá webová aplikace pro společnou čtenářskou výzvu od 25. do 31. prosince 2026. Na každém řádku je jeden den a dvě možnosti pro každého člena rodiny: 15 nebo 30 minut.

## Spuštění

Stačí statický webový server. Například:

```sh
python3 -m http.server 8000
```

Potom otevřete `http://localhost:8000`. Bez nastaveného Supabase se změny ukládají jen v aktuálním prohlížeči. Stránka to zřetelně označuje.
Zkušební místní záznamy se po připojení Supabase nepřenášejí do sdílené tabulky.

## Sdílení mezi telefony

1. Vytvořte projekt v [Supabase](https://supabase.com/).
2. V SQL Editoru spusťte [supabase.sql](supabase.sql).
   Po nasazení změn pravidel spusťte tento soubor znovu, aby nová omezení platila i v databázi.
3. Project URL a **Publishable key** jsou v `config.js` nastavené. Publishable key patří do klientské aplikace; secret key tam nikdy nevkládejte.
4. V **Authentication → Providers → Email** zapněte přihlášení heslem a v nastavení autentizace vypněte veřejnou registraci. V **Authentication → Users → Add user → Create new user** vytvořte čtyři účty, každému nastavte vlastní heslo a zapněte **Auto Confirm User**:

   | Jméno na stránce | Interní přihlašovací adresa |
   | --- | --- |
   | Táta | `tata@reading-challenge.example` |
   | Máma | `mama@reading-challenge.example` |
   | Evča | `evca@reading-challenge.example` |
   | Jitka | `jitka@reading-challenge.example` |

   Tyto adresy jsou pouze interní identifikátory pro Supabase. Nikdo nemusí mít skutečnou e-mailovou schránku. Hesla nevkládejte do repozitáře ani do `config.js`.
   Zapomenuté heslo musí správce změnit v Supabase, protože k interním adresám neexistují schránky.
5. Nahrajte statické soubory na HTTPS hosting. Připravený GitHub Pages workflow je v `.github/workflows/pages.yml`; v nastavení repozitáře zvolte **Pages → Build and deployment → GitHub Actions**.

Každý přihlášený člen vidí celou tabulku, ale může měnit pouze svůj sloupec a jen dnešní nebo včerejší den podle pražského času. Omezení vynucuje také databáze po spuštění aktuálního `supabase.sql`. Stránka načítá změny při návratu do okna a každých 15 sekund. Prohlížeč potřebuje připojení k zápisu; při výpadku zůstane vidět poslední načtený stav.
