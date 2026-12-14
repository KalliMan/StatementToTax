# StatementToTax

Безплатен инструмент с отворен код, който работи изцяло в браузъра: качвате извлеченията от брокера си и
виждате какво точно да попълните в годишната данъчна декларация (Приложение 5 и Приложение 8).

Free, open-source, browser-only tool: upload your broker statements and see exactly what to fill in the
Bulgarian annual tax return (Appendix 5 and Appendix 8).

## Поверителност / Privacy

**BG:** Файловете се четат само в браузъра ви и никога не се изпращат никъде. Content-Security-Policy на
сайта блокира всякакви изходящи връзки.

**EN:** Files are read only in your browser and are never uploaded. The site's Content-Security-Policy blocks
any outgoing connection.

## Статус / Status

**BG:** В процес на разработка. Версия 1 ще поддържа Revolut и E*Trade за данъчна 2026 г.

**EN:** Work in progress. Version 1 will support Revolut and E*Trade for tax year 2026.

## Development

Requires Node 24 (see `.nvmrc`).

```
npm ci
npm run dev          # start the dev server
npm test             # unit tests
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm run build        # production build into dist/
SEC_USER_AGENT="Your Name you@example.com" npm run countries:fetch   # rebuild the issuer-country table from SEC EDGAR
```

Project rules for contributors and for Claude sessions are in [CLAUDE.md](CLAUDE.md).

## Disclaimer

The tool is not tax advice. You are responsible for the return you file. / Инструментът не е данъчна
консултация. Вие отговаряте за подадената декларация.

## License

Apache-2.0, see [LICENSE](LICENSE).
