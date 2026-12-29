# data-pipeline/fonts/source

Source fonts as they came, downloaded on 21 October 2026 from the official google/fonts repository. `fonts/build.py` makes the app's one font, `public/fonts/anek-bangla.woff2`, from Anek Bangla;
nothing reads Noto Sans Bengali now.

| File                             | Source URL                                                                                                 | Licence                                 | Size (bytes) | sha256                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------ | ------------------------------------------------------------------ |
| `AnekBangla[wdth,wght].ttf`      | https://raw.githubusercontent.com/google/fonts/main/ofl/anekbangla/AnekBangla%5Bwdth,wght%5D.ttf           | SIL OFL 1.1 (`AnekBangla-OFL.txt`)      | 1,344,456    | `8b4ec2eaf7400ea9903718a4addf3135475292e6e0b04db7735d0f999289d919` |
| `AnekBangla-OFL.txt`             | https://raw.githubusercontent.com/google/fonts/main/ofl/anekbangla/OFL.txt                                 | —                                       | 4,379        | `de62be758bba267e653a5f457dfebb4680957e2c343eb3e7de15aff4746bed05` |
| `NotoSansBengali[wdth,wght].ttf` | https://raw.githubusercontent.com/google/fonts/main/ofl/notosansbengali/NotoSansBengali%5Bwdth,wght%5D.ttf | SIL OFL 1.1 (`NotoSansBengali-OFL.txt`) | 463,668      | `dcd42978094e584a849c84a51450eeac40c8826057d566ea6d4b9627a403a05a` |
| `NotoSansBengali-OFL.txt`        | https://raw.githubusercontent.com/google/fonts/main/ofl/notosansbengali/OFL.txt                            | —                                       | 4,383        | `754f0e221aa7d5a915489f3bf1f20fe53ddc35ab2834a4d91656d78f9622de70` |

Sizes match the GitHub contents API listing of each folder at download time.

## Checked

Both files open in HarfBuzz with these axes:

| Font              | Family (name ID 1)   | wght                 | wdth                  | upem |
| ----------------- | -------------------- | -------------------- | --------------------- | ---- |
| Anek Bangla       | "Anek Bangla Medium" | 100–800, default 500 | 75–125, default 100   | 2000 |
| Noto Sans Bengali | "Noto Sans Bengali"  | 100–900, default 400 | 62.5–100, default 100 | 1000 |
