# [3.6.0](https://github.com/wardellbagby/lyricistant/compare/v3.5.6...v3.6.0) (2026-12-21)


### Bug Fixes

* drop the unused theme data from the editor ([c092acb](https://github.com/wardellbagby/lyricistant/commit/c092acbe6336b446801555164aacb549ca80c298))
* hide the iPad's shortcut bar while a hardware keyboard is connected ([da377ff](https://github.com/wardellbagby/lyricistant/commit/da377ffb64c30a32be3020a759223ce518820629))
* keep the same gap below everything at the bottom of the screen ([7911d5c](https://github.com/wardellbagby/lyricistant/commit/7911d5cd8d18b89ffb83f06334e11eee570d3d3d))


### Features

* add or edit the header link from the overflow menu ([7c0cf1a](https://github.com/wardellbagby/lyricistant/commit/7c0cf1a6d17da329484c79d962c43074cdb39963))
* link the Mac download to the Mac App Store ([932c683](https://github.com/wardellbagby/lyricistant/commit/932c683f1e053dd76f7604d7487d5fa448b1b3a6))
* parse a link-only first-line comment and ignore it in notebook titles and previews ([44ee977](https://github.com/wardellbagby/lyricistant/commit/44ee977ad24735ee7528d473f7761fcc0b30f40d))
* rename the storage preference to Lyrics storage location ([eea4422](https://github.com/wardellbagby/lyricistant/commit/eea4422f944fca9df1a1631da50ca5a15570f8c3))
* show the header link as a chip in the editor ([658c23a](https://github.com/wardellbagby/lyricistant/commit/658c23acb6e182c6eb80f4fe9c117f782f4d5b67))
* show the title above the editor in the large layout ([e321355](https://github.com/wardellbagby/lyricistant/commit/e321355ac344fc03eeb3fb7b8bef36de33b8ce08))
* simplify preferences (always Roboto, flat paper top, sentence-case About) ([d2a6333](https://github.com/wardellbagby/lyricistant/commit/d2a6333c2cac21479a30ac8e16f3248d9f5edb78))
* wire up the iOS app's Mac menu items ([9807028](https://github.com/wardellbagby/lyricistant/commit/98070280bce192b1469766e9423d17ba8b874832))



## [3.5.6](https://github.com/wardellbagby/lyricistant/compare/v3.5.5...v3.5.6) (2026-12-19)


### Bug Fixes

* let full screen dialogs cover the safe areas and pad their content instead ([7d5cdcc](https://github.com/wardellbagby/lyricistant/commit/7d5cdcc96081f706ed6c5db2d725690927461e3e))


### Features

* always save as .lyrics in the notebook and hide the default file type preference ([54b4f82](https://github.com/wardellbagby/lyricistant/commit/54b4f82e629ff05beb401b69b744e91b12cc324d))
* shadow the notebook's header once its lyrics scroll under it ([b40a1ba](https://github.com/wardellbagby/lyricistant/commit/b40a1baa409a1766b637188d96c1f39c39b1b351))
* sit the notebook's search bar lower and fade the lyrics under it ([05662ab](https://github.com/wardellbagby/lyricistant/commit/05662ab04d9028be361e43e4eecb7a8108dcdcf6))



## [3.5.5](https://github.com/wardellbagby/lyricistant/compare/v3.5.4...v3.5.5) (2026-12-18)


### Bug Fixes

* keep the editor as it is while it slides back to the notebook ([d2128c4](https://github.com/wardellbagby/lyricistant/commit/d2128c40d79386b3f7dece172681663ac40782c0))


### Features

* **electron:** drop Open and Open recent from the File menu in the notebook ([8546064](https://github.com/wardellbagby/lyricistant/commit/854606484ae1bd39ad85e543eac0c866ba74d806))


### Performance Improvements

* stop listing the notebook's storage every time it's shown ([81c4a18](https://github.com/wardellbagby/lyricistant/commit/81c4a184267e00e185f5cf5142b6920810b49764))



## [3.5.4](https://github.com/wardellbagby/lyricistant/compare/v3.5.3...v3.5.4) (2026-12-18)


### Bug Fixes

* hide the browser's clear button in the notebook search bar ([0dabf7c](https://github.com/wardellbagby/lyricistant/commit/0dabf7c843d712035621deb091254f1e47c60e5e))


### Features

* move deleting every lyric into the notebook's overflow menu ([907e4e5](https://github.com/wardellbagby/lyricistant/commit/907e4e5fb8331f716896b40bed26c70608946645))
* **screenshotter:** take the screenshots in notebook mode ([9be134a](https://github.com/wardellbagby/lyricistant/commit/9be134a452308035e901d78d9fe3087b4af58bf3))



## [3.5.3](https://github.com/wardellbagby/lyricistant/compare/v3.5.2...v3.5.3) (2026-12-18)


### Bug Fixes

* inset the notebook's search bar and use a small new lyrics button ([b1c90dd](https://github.com/wardellbagby/lyricistant/commit/b1c90dd8f4819a25fac9af2a17fd3413a715aaa5))
* **ios:** keep the keyboard shortcut bar hidden when running on a Mac ([adc2f34](https://github.com/wardellbagby/lyricistant/commit/adc2f34bfd1be5dcf7bbf5845fecc28c1e70fb2c))
* keep a row of unfaded text from showing above the detail pane ([dc5068c](https://github.com/wardellbagby/lyricistant/commit/dc5068c31c416bdd5ac0d77c503110a235640e02))
* keep the editor from covering the menu bar's shadow in light mode ([723f761](https://github.com/wardellbagby/lyricistant/commit/723f7616ee161fb072c9e9bc51692171b108f4de))
* keep the notebook from sliding away when the hidden editor has focus ([295a60d](https://github.com/wardellbagby/lyricistant/commit/295a60ddb1e78fffc02d32c189179a9ae5b180b2))
* sit the notebook's search bar lower ([4b62ecd](https://github.com/wardellbagby/lyricistant/commit/4b62ecd04d872bcce09a90380e5d8b1582705c3c))


### Features

* add a create new lyrics item to the notebook's overflow menu ([51bb371](https://github.com/wardellbagby/lyricistant/commit/51bb371258a18d99e4c381e8d215c81aa9b81060))
* bring back file history for notebook lyrics ([b02b1b3](https://github.com/wardellbagby/lyricistant/commit/b02b1b32997561d17e1e4f676a60293214f20934))
* close the detail pane and hide the back button in readonly mode ([d53d4e7](https://github.com/wardellbagby/lyricistant/commit/d53d4e71c14bcf5772b5b4e5ee94ae551971f834))
* let the notebook scroll under the home indicator ([179d6f1](https://github.com/wardellbagby/lyricistant/commit/179d6f1bb4a13f4edce6e4a293d6e22b36c7d8ef))
* replace the overflow menu's new lyrics item with an empty state button ([1d10d8f](https://github.com/wardellbagby/lyricistant/commit/1d10d8f0ec8ef475c022879caf6b0778bed1e5b4))



## [3.5.2](https://github.com/wardellbagby/lyricistant/compare/v3.5.1...v3.5.2) (2026-12-15)


### Bug Fixes

* import files that the platform couldn't give a path ([5b263e3](https://github.com/wardellbagby/lyricistant/commit/5b263e3004547e6ba2771d02298c0a1670f338e8))


### Features

* show the iCloud sync status in the notebook ([f7213eb](https://github.com/wardellbagby/lyricistant/commit/f7213eb9c3ce91c88186dc7d0734d9a2bde860d4))


### Performance Improvements

* do the heavy lifting of importing lyrics in a worker ([fbb7d19](https://github.com/wardellbagby/lyricistant/commit/fbb7d193887689c905c05fff483b59fce40d99fb))



## [3.5.1](https://github.com/wardellbagby/lyricistant/compare/v3.5.0...v3.5.1) (2026-12-14)


### Bug Fixes

* **ios:** hide the scrollbars macOS adds to the app's scrolling areas ([e613a47](https://github.com/wardellbagby/lyricistant/commit/e613a471bb40f8fbbb345479caefe949ad8ee92f))
* **ios:** remove the bar along the top of the window on a Mac ([8ff3cd2](https://github.com/wardellbagby/lyricistant/commit/8ff3cd22cee82d3b2eaf4ce7de4e21c40ab1ccd9))
* **ios:** zoom through the viewport instead of pageZoom when running on a Mac ([e1f2535](https://github.com/wardellbagby/lyricistant/commit/e1f2535a0001e30c1b4489c54f925ecfb40c4568))
* **renderer:** keep notebook cards full height in the column layout ([32e350f](https://github.com/wardellbagby/lyricistant/commit/32e350f3f82b38d8ccf704cc72004a81da772cc7))


### Features

* add a setting to delete every lyric in the notebook ([abf7a72](https://github.com/wardellbagby/lyricistant/commit/abf7a727927cc8c685b3553a8cae47152b157842))
* keep the modified time of lyrics imported into the notebook ([0f65085](https://github.com/wardellbagby/lyricistant/commit/0f650853c6781043246b3f57d7f53cdc1dd6398c))
* **renderer:** scroll the notebook under its search bar ([d69f452](https://github.com/wardellbagby/lyricistant/commit/d69f452937d3ff7e7fa6a3cb7321c3a68f41ffba))
* search the full text of lyrics in the notebook ([b42c266](https://github.com/wardellbagby/lyricistant/commit/b42c266470a540f9bb0255b4db8185d8d916331c))


### Performance Improvements

* summarize long arrays when logging messages ([7e2e27d](https://github.com/wardellbagby/lyricistant/commit/7e2e27d9033373994747433ebf47a584a1a1dc4f))



# [3.5.0](https://github.com/wardellbagby/lyricistant/compare/v3.4.7...v3.5.0) (2026-12-14)


### Bug Fixes

* **android:** drop the include-only backup rules ([e36a2db](https://github.com/wardellbagby/lyricistant/commit/e36a2dba1ea0a96013c019c715b7144dc466f445))
* **build:** keep DI-Compiler's type checker in sync with ts-loader ([1caa5e0](https://github.com/wardellbagby/lyricistant/commit/1caa5e0a1a441e26424e0610cc14fb98f7101d98))
* disable the save button when entering an empty file name ([af1641a](https://github.com/wardellbagby/lyricistant/commit/af1641a777e2a2010b4d5d826f965c43a9475390))
* improve slow initial load times due to rhyme/diags loading ([e4c4d7f](https://github.com/wardellbagby/lyricistant/commit/e4c4d7f7341d41f33fdf737dfe17b1c9de848abb))
* **ios:** fix text size and typing bar when running on a Mac ([c18a385](https://github.com/wardellbagby/lyricistant/commit/c18a385bb6bdbdc27a052cf56dd0b5d381538c01))
* **ios:** make iCloud sync safe around open lyrics, failures and big notebooks ([32601fc](https://github.com/wardellbagby/lyricistant/commit/32601fcad3c02d2a1578280010f000983392502f))
* **ios:** resize the web view above the soft keyboard again ([d57f76d](https://github.com/wardellbagby/lyricistant/commit/d57f76d63dbcb375ea073991e3faec2e1991b3ee))
* keep unsaved text when moving between files and the notebook ([35e7354](https://github.com/wardellbagby/lyricistant/commit/35e735489079aba069fb78eb776fdcb1b73cee42))
* **mobile:** honor dropped files and run without native plugins in a browser ([95db8fc](https://github.com/wardellbagby/lyricistant/commit/95db8fc13edd5026a7e73a67df37b0a85a180411))
* name imported lyrics after the file, and survive an unreadable one ([70a12fd](https://github.com/wardellbagby/lyricistant/commit/70a12fda3c9762fd4659e7adc08047e2ef679212))
* notebook lyrics are autosaved, so never ask about saving them ([9520969](https://github.com/wardellbagby/lyricistant/commit/9520969e073bc25781719514337c902603fd38b8))
* **renderer:** lay out the download buttons in columns ([e2be2ac](https://github.com/wardellbagby/lyricistant/commit/e2be2accfd296ec82ed7d1a3144c271907965a71))
* **renderer:** only allow selecting text in the editor ([1fd21cd](https://github.com/wardellbagby/lyricistant/commit/1fd21cdc6ee4462c67b2491e3f202341a1ec27a4))
* **screenshotter:** make the runner work under mocha again ([d73a728](https://github.com/wardellbagby/lyricistant/commit/d73a728ed4b1cb10277ff1386f48c4618b1a9015))


### Build System

* upgrade Capacitor to 9 ([f516532](https://github.com/wardellbagby/lyricistant/commit/f51653256a5fe71300da7891c5d7c1141490876d))
* upgrade Electron, Webpack and related tooling ([f3200e6](https://github.com/wardellbagby/lyricistant/commit/f3200e6c0cd94e5d8aa25891c2e0af8008c53012))


### Features

* add a preference for keeping lyrics in the notebook or in files ([3f1b4a3](https://github.com/wardellbagby/lyricistant/commit/3f1b4a30308deb8cd7d99157ba0ac06015f2be26))
* add app-private lyrics storage and library ([41cccbd](https://github.com/wardellbagby/lyricistant/commit/41cccbd21f3300767f10f6efbe95d84c663025bf))
* add Export all lyrics to the Notebook menu ([5568e0d](https://github.com/wardellbagby/lyricistant/commit/5568e0d3ca40ba2d4a681976c072363ec3a8c823))
* add Import lyrics to the Notebook menu ([2dfa69d](https://github.com/wardellbagby/lyricistant/commit/2dfa69dbc19f851a5684b1f1c29513b641f53d0d))
* add the Notebook page and an editable lyrics title ([04519c1](https://github.com/wardellbagby/lyricistant/commit/04519c1433db5e4f147db2f9eb421b7ee457a287))
* export the whole notebook as a zip ([4cf812f](https://github.com/wardellbagby/lyricistant/commit/4cf812f8b3afdd7a014932b71b211db5fb1d68f6))
* import lyrics into the notebook from files ([c1f5a0e](https://github.com/wardellbagby/lyricistant/commit/c1f5a0e346172e935a969cfea03961ee5ec56822))
* **ios:** sync the notebook with iCloud via CloudKit ([0f84a52](https://github.com/wardellbagby/lyricistant/commit/0f84a52e0607a9ed023ad5cfd22913cb6b4e92fa))
* let platforms pick several files at once to import ([2c6be75](https://github.com/wardellbagby/lyricistant/commit/2c6be754a4a05ad87782812b30c81a71b2088a9b))
* manage the lyrics library from the platform ([eeed9e5](https://github.com/wardellbagby/lyricistant/commit/eeed9e5a33a581fece686e0ee3ec3cd7c0a29192))
* **mobile:** pick several files natively on iOS and Android ([db6490b](https://github.com/wardellbagby/lyricistant/commit/db6490be045120b7492469d8748c3bcf4a833cdb))
* **mobile:** return to the notebook with the back button ([b55b772](https://github.com/wardellbagby/lyricistant/commit/b55b772de77be519d4d86ab79940b763d8365a5a))
* only show the lyrics title in the editor in the small layout ([9a2cc5f](https://github.com/wardellbagby/lyricistant/commit/9a2cc5fbc616f4f00e27ed6fb3ac73c0a2951bed))
* pad the notebook sides and lay its cards out in columns on large layouts ([ed26da3](https://github.com/wardellbagby/lyricistant/commit/ed26da3c218024786de01fc29b68ea82556e5920))
* **renderer:** round the app's corners ([a209a1f](https://github.com/wardellbagby/lyricistant/commit/a209a1f3fe1189890f79ffaa78ef87c1e2b730ed))
* **renderer:** round the corners of drawers ([6235cc0](https://github.com/wardellbagby/lyricistant/commit/6235cc00f2f9438ea857021fdce42d70dbdf09d1))
* replace detail pane toggle FAB with an edge chevron bar ([1b82474](https://github.com/wardellbagby/lyricistant/commit/1b8247476df835d7283b31328870f20a7953a555))


### BREAKING CHANGES

* the Android app now requires Android 8 or newer, and the iOS app requires iOS 16
or newer.
* the desktop app now requires macOS 13 or newer, and building
requires Node 22.15 or newer.



## [3.4.7](https://github.com/wardellbagby/lyricistant/compare/v3.4.6+ios...v3.4.7) (2025-01-13)


### Features

* **ios:** support setting a file name before saving ([4a7acc5](https://github.com/wardellbagby/lyricistant/commit/4a7acc500b332a056142b25c986c3bb78c2e06c6))
* **web:** support setting a file name for browsers that only download ([f68da31](https://github.com/wardellbagby/lyricistant/commit/f68da31758188f7e79f2b7d0cc4504c59ab158b0))



## [3.4.6](https://github.com/wardellbagby/lyricistant/compare/v3.4.5...v3.4.6) (2025-01-05)


### Bug Fixes

* **ios:** stop pretending to resave files after initial save ([111796b](https://github.com/wardellbagby/lyricistant/commit/111796b3606c6c4edf5e0a511b73205f4707a902))



## [3.4.5](https://github.com/wardellbagby/lyricistant/compare/v3.4.4...v3.4.5) (2025-01-02)



## [3.4.4](https://github.com/wardellbagby/lyricistant/compare/v3.4.3...v3.4.4) (2025-01-01)



## [3.4.3](https://github.com/wardellbagby/lyricistant/compare/v3.4.2...v3.4.3) (2024-04-23)


### Bug Fixes

* **readonly:** disable selecting rhymes, fixes, and "surprise me" button when readonly is enabled ([8d8b0b4](https://github.com/wardellbagby/lyricistant/commit/8d8b0b43c822ee0077a35d8f78b9aba5e9c00516))



## [3.4.2](https://github.com/wardellbagby/lyricistant/compare/v3.4.1...v3.4.2) (2024-04-22)


### Features

* improve light theme color scheme ([91ccaaf](https://github.com/wardellbagby/lyricistant/commit/91ccaaf77ffdc90112cd286020ae6db4ee9f417a))



## [3.4.1](https://github.com/wardellbagby/lyricistant/compare/v3.4.0...v3.4.1) (2024-04-22)


### Bug Fixes

* match closed panel rhymes to the extended panel rhymes ([eae6aba](https://github.com/wardellbagby/lyricistant/commit/eae6aba2766558e9d19725eede98ae2f69271b1f))



# [3.4.0](https://github.com/wardellbagby/lyricistant/compare/v3.3.4+web.electron...v3.4.0) (2024-04-22)


### Features

* add readonly mode ([d8664dd](https://github.com/wardellbagby/lyricistant/commit/d8664dd40ae4509caeb876a6906e4fcc5c95d88b))
* move "inspiration" button into the rhymes detail pane ([461e71f](https://github.com/wardellbagby/lyricistant/commit/461e71f600c54914b244c4805d919950f151052c))
* show rhymes on phones when not expanded ([6fc981c](https://github.com/wardellbagby/lyricistant/commit/6fc981c3e26fd0f46326aee09f04c53c1a5e1c27))



## [3.3.4](https://github.com/wardellbagby/lyricistant/compare/v3.3.3...v3.3.4) (2024-04-21)


### Features

* hide scrollbars ([7dcacb5](https://github.com/wardellbagby/lyricistant/commit/7dcacb5f9d0e9c5b40bc3bb607bec1932154bed3))



## [3.3.3](https://github.com/wardellbagby/lyricistant/compare/v3.3.2+ios...v3.3.3) (2024-04-20)


### Bug Fixes

* **ios:** support iOS writing to external files properly ([928ddb8](https://github.com/wardellbagby/lyricistant/commit/928ddb87f20eba706b0ac39d866f01f88de5d516))



## [3.3.2](https://github.com/wardellbagby/lyricistant/compare/v3.3.1+electron.ios...v3.3.2) (2023-10-13)



## [3.3.1](https://github.com/wardellbagby/lyricistant/compare/v3.3.0...v3.3.1) (2023-10-13)


### Bug Fixes

* support opening files external files on iOS on physical devices ([4060934](https://github.com/wardellbagby/lyricistant/commit/4060934ac1c156aad41a5e54cdc1c03e8142631e))



# [3.3.0](https://github.com/wardellbagby/lyricistant/compare/v3.2.0...v3.3.0) (2023-07-24)


### Bug Fixes

* scope syllable counts for lines that start with whitespace to line ([ecdda35](https://github.com/wardellbagby/lyricistant/commit/ecdda3598d3b79b811a65a9063db585f1ace2f4f))


### Features

* add grammar and spellchecking support ([cd3e567](https://github.com/wardellbagby/lyricistant/commit/cd3e567b0b906c49e58a399a4ff04081f04cf23d))



# [3.2.0](https://github.com/wardellbagby/lyricistant/compare/v3.1.3...v3.2.0) (2023-07-08)


### Features

* add a mark to words that are currently being used to find rhymes ([10307e3](https://github.com/wardellbagby/lyricistant/commit/10307e38987e4e9a891568e0618421156d24f962))



## [3.1.3](https://github.com/wardellbagby/lyricistant/compare/v3.1.2...v3.1.3) (2023-07-04)


### Bug Fixes

* remove blue bars above and below editor in light mode ([607fc84](https://github.com/wardellbagby/lyricistant/commit/607fc844d38d31dc28eb0ef9f4e4090c31623cf1))


### Features

* improve contrast for light theme ([6731c22](https://github.com/wardellbagby/lyricistant/commit/6731c224d1851c2d4bdc63dba797ed20770136a1))



## [3.1.2](https://github.com/wardellbagby/lyricistant/compare/v3.1.1...v3.1.2) (2023-07-04)


### Features

* add soft fade when lyrics are under menu or detail pane ([b6a2fb8](https://github.com/wardellbagby/lyricistant/commit/b6a2fb8cb2e4c29be6c5fecc2adaab0b8140855f))
* don't auto hide detail pane when soft keyboard is shown on large mobile devices ([c564d87](https://github.com/wardellbagby/lyricistant/commit/c564d878cc6a8b90ed40dfa5303a96914cc388e9))



## [3.1.1](https://github.com/wardellbagby/lyricistant/compare/v3.1.0...v3.1.1) (2023-07-02)


### Bug Fixes

* allow highlighting text starting from the end of the selection ([0798354](https://github.com/wardellbagby/lyricistant/commit/0798354515047140b73e8c4484b425a7377848b8))



# [3.1.0](https://github.com/wardellbagby/lyricistant/compare/v3.0.0...v3.1.0) (2023-04-11)


### Features

* always enable "inspiration button" ([3f6c28d](https://github.com/wardellbagby/lyricistant/commit/3f6c28d9da20ad0d2e89d17d52e1ed7824dc1d14))



# [3.0.0](https://github.com/wardellbagby/lyricistant/compare/v2.1.2...v3.0.0) (2023-04-03)


### Bug Fixes

* properly debounce when typing ([0084db4](https://github.com/wardellbagby/lyricistant/commit/0084db439f7c5ffdc80922b2bd33a1e4e0e75b62))
* re-enable animations when opening and closing certain modals. ([30a4b70](https://github.com/wardellbagby/lyricistant/commit/30a4b702fdd85b66c4fca63204099a5d6e100877))


### Features

* add ability to hide the detail pane (rhymes and dictionary) ([e771ef8](https://github.com/wardellbagby/lyricistant/commit/e771ef8af5b918b2a2d353ca9d415db63623a559))
* add the new Lyricistant logo and change the theme colors ([d9829dc](https://github.com/wardellbagby/lyricistant/commit/d9829dc3bdbe2da4db7201f047ed0e4ccbf5a480))
* increase potential "perfect" rhyme count when using datamuse ([87892c5](https://github.com/wardellbagby/lyricistant/commit/87892c58a73d4b97f52a5cf9f7774b19488ac643))
* **mobile:** hide and show the detail pane based on the keyboard ([3f7ca31](https://github.com/wardellbagby/lyricistant/commit/3f7ca3175491c58d2b29da7db68ad6c723e0497e))
* support comments, todo, and section markers in lyrics ([fc003ee](https://github.com/wardellbagby/lyricistant/commit/fc003eef8e97771593a0b024517c45f85bafea1c))



## [2.1.2](https://github.com/wardellbagby/lyricistant/compare/v2.1.1...v2.1.2) (2022-12-08)


### Bug Fixes

* don't show old dictionary query when the next query fails ([d45674a](https://github.com/wardellbagby/lyricistant/commit/d45674afa4a1fe127b03186d4e93068c17949f0b))
* **web:** don't crash when cancelling saving logs ([2365bce](https://github.com/wardellbagby/lyricistant/commit/2365bce3bc17ff8d866f2f936d86d76777fdc798))



## [2.1.1](https://github.com/wardellbagby/lyricistant/compare/v2.1.0...v2.1.1) (2022-12-04)


### Performance Improvements

* improve performance when typing by reducing work on every keypress ([a981ac4](https://github.com/wardellbagby/lyricistant/commit/a981ac42a214daf4160c358f12e59dac578afbfc))



# [2.1.0](https://github.com/wardellbagby/lyricistant/compare/v2.0.1+web...v2.1.0) (2022-11-30)


### Features

* add "Inspire?" button to show random words if the user is idle on an empty line ([de02559](https://github.com/wardellbagby/lyricistant/commit/de02559c8d8be7091a3e9689fd124f0fd8da9b1e))



## [2.0.1](https://github.com/wardellbagby/lyricistant/compare/v2.0.0...v2.0.1) (2022-08-11)


### Bug Fixes

* **web:** don't leave app when pressing close on About dialog on Safari ([6138cf8](https://github.com/wardellbagby/lyricistant/commit/6138cf8df0f8ccabf7bee1629935ddafe7464f6e))



# [2.0.0](https://github.com/wardellbagby/lyricistant/compare/v1.4.2+electron...v2.0.0) (2022-08-08)


### Bug Fixes

* **web:** stop assuming files were saved when Save Dialog is closed ([32a5bcb](https://github.com/wardellbagby/lyricistant/commit/32a5bcb280d263d9e3e71be748893f2dbd1fa399))


### Features

* add in dictionary look-ups when typing lyrics ([007bb5d](https://github.com/wardellbagby/lyricistant/commit/007bb5daafdd1b18457693f909b22039266fb298))
* add more interesting placeholder text ([868cef4](https://github.com/wardellbagby/lyricistant/commit/868cef4171a130980fb7718350f25ec66bcccf66))
* change the menu bar to match the new rhymes & dictionary designs ([f85185e](https://github.com/wardellbagby/lyricistant/commit/f85185e803fbdc2ceec976d0d9255b4af8d01e42))
* revamp rhymes to have a more condensed display ([6a8bcd7](https://github.com/wardellbagby/lyricistant/commit/6a8bcd743887b304a0b01822360458f04b3ad724))


### Performance Improvements

* improve fps when actively typing ([35259b9](https://github.com/wardellbagby/lyricistant/commit/35259b92e591b32580cf8d99cb210039de44cc19))



## [1.4.2](https://github.com/wardellbagby/lyricistant/compare/v1.4.1...v1.4.2) (2022-07-31)


### Bug Fixes

* **electron:** fix issue with loading v1 lyrics in electron ([00a97cf](https://github.com/wardellbagby/lyricistant/commit/00a97cf79f29988de1af9e62bec2166443beb408))



## [1.4.1](https://github.com/wardellbagby/lyricistant/compare/v1.4.0...v1.4.1) (2022-07-25)


### Bug Fixes

* don't crash when a context line doesn't exist ([581a540](https://github.com/wardellbagby/lyricistant/commit/581a54068c2cb79c6c656426f1782eb0536deafb))
* don't crash when attempting to create chunks after multiple context lines ([b0bf1de](https://github.com/wardellbagby/lyricistant/commit/b0bf1deaf5ea96a8b24637cce36def5d723f1f39))
* don't crash when opening new files after modifying text ([17cd5eb](https://github.com/wardellbagby/lyricistant/commit/17cd5ebe2cf5dffaa59630a05cc2e979360939fc))
* **web:** stop showing "couldn't open file" on file open cancel ([7459dfe](https://github.com/wardellbagby/lyricistant/commit/7459dfe8ac2607d118a6115d283be261122b9128))



# [1.4.0](https://github.com/wardellbagby/lyricistant/compare/v1.3.26+web...v1.4.0) (2022-07-24)


### Bug Fixes

* put max cap on file history to avoid history being lost ([030f7d9](https://github.com/wardellbagby/lyricistant/commit/030f7d9c42e77755767e6a2c56bd5c176b5ffe7b))
* stop crashing when cancelling download logs dialog ([300a123](https://github.com/wardellbagby/lyricistant/commit/300a12354d91ce26bebf01c8580162a77d9eef59))


### Build System

* **electron:** stop doing i386 and armv7l builds ([b321bf3](https://github.com/wardellbagby/lyricistant/commit/b321bf341f05b14abdac0fcb8e7727dc79268730))


### Features

* add ability to download logs during crashes ([a4b5370](https://github.com/wardellbagby/lyricistant/commit/a4b537060a5ce1e86abe690256b5e104f06d2709))
* compare file history changes to the current editor text ([8ecc14f](https://github.com/wardellbagby/lyricistant/commit/8ecc14f945be61186af34751af16eab7d75e8707))
* save file history when idle instead of every 30 seconds ([861ef18](https://github.com/wardellbagby/lyricistant/commit/861ef18e14fa63927836675feabcdfe0e8bfd211))
* show changed lines when viewing file history ([5a7617c](https://github.com/wardellbagby/lyricistant/commit/5a7617ca953eb1b58a8384a16df9f60bfac9073d))
* show empty lines and end of file in file history ([a0a32e6](https://github.com/wardellbagby/lyricistant/commit/a0a32e628612615eb5c6c597a5eb760833cfc205))


### BREAKING CHANGES

* **electron:** Users will no longer be able to download or upgrade to
32bit versions of Lyricistant.



## [1.3.26](https://github.com/wardellbagby/lyricistant/compare/v1.3.25+web...v1.3.26) (2022-07-15)


### Bug Fixes

* **web:** don't show first launch when deep linking ([30fdee9](https://github.com/wardellbagby/lyricistant/commit/30fdee9a6c8376e8d475b96b62a4264ccb1f0efa))



## [1.3.25](https://github.com/wardellbagby/lyricistant/compare/v1.3.24...v1.3.25) (2022-07-15)


### Bug Fixes

* **web:** allow downloads to the latest available version ([0923492](https://github.com/wardellbagby/lyricistant/commit/092349291ebbfa8ac999b543f04694a8a809cc61))



## [1.3.24](https://github.com/wardellbagby/lyricistant/compare/v1.3.23+ios...v1.3.24) (2022-07-15)



## [1.3.23](https://github.com/wardellbagby/lyricistant/compare/v1.3.22...v1.3.23) (2022-06-07)



## [1.3.22](https://github.com/wardellbagby/lyricistant/compare/v1.3.21...v1.3.22) (2022-06-07)



## [1.3.21](https://github.com/wardellbagby/lyricistant/compare/v1.3.20+ios...v1.3.21) (2022-06-06)


### Bug Fixes

* don't crash when failing to load unsaved lyrics ([81edabf](https://github.com/wardellbagby/lyricistant/commit/81edabf9984c3b8768c6e9695872a6e42ae85f50))
* **electron:** don't crash when starting offline ([b4724c4](https://github.com/wardellbagby/lyricistant/commit/b4724c4bcd8b97e4dd7f76984ed5577532183887))



## [1.3.20](https://github.com/wardellbagby/lyricistant/compare/v1.3.19...v1.3.20) (2022-05-22)



## [1.3.19](https://github.com/wardellbagby/lyricistant/compare/v1.3.18+electron...v1.3.19) (2022-05-22)


### Bug Fixes

* **electron:** stop showing first launch dialog so often ([36dfcca](https://github.com/wardellbagby/lyricistant/commit/36dfcca0f56513e64dc1c389690d38bf0a9c71ca))



## [1.3.18](https://github.com/wardellbagby/lyricistant/compare/v1.3.17...v1.3.18) (2022-04-27)


### Bug Fixes

* **electron:** stop saving logs with .lyrics extension ([4ef2428](https://github.com/wardellbagby/lyricistant/commit/4ef24289e3ed8fd4d4bc26058f28efc77917b72a))


### Features

* **electron:** enable spell checking ([deaaaa9](https://github.com/wardellbagby/lyricistant/commit/deaaaa97d7e395f9423201a5553a5f33cb03655b))



## [1.3.17](https://github.com/wardellbagby/lyricistant/compare/v1.3.16...v1.3.17) (2022-04-09)


### Bug Fixes

* saving a file for the first time will allow re-saves ([7e5c996](https://github.com/wardellbagby/lyricistant/commit/7e5c99632ca8d87eed87a06f092ec2ad3fd8bac5))



## [1.3.16](https://github.com/wardellbagby/lyricistant/compare/v1.3.15+android...v1.3.16) (2022-03-20)


### Bug Fixes

* **electron:** support updates when latest release isn't for electron ([fb944e0](https://github.com/wardellbagby/lyricistant/commit/fb944e0dc05ddd3fddd36eb9a557af3dc8dffe9b))
* keep editor font, background and text size on new file creation ([17f1d8a](https://github.com/wardellbagby/lyricistant/commit/17f1d8a35eda8bc5db480b09dec18d5d4e39fed8))



## [1.3.15](https://github.com/wardellbagby/lyricistant/compare/v1.3.14...v1.3.15) (2022-03-19)


### Bug Fixes

* **android:** don't prompt that data will be lost when clicking links ([609ef27](https://github.com/wardellbagby/lyricistant/commit/609ef274562a631a82e3634ee0f3f9094f4e7850))



## [1.3.14](https://github.com/wardellbagby/lyricistant/compare/v1.3.13...v1.3.14) (2022-03-07)


### Bug Fixes

* **electron:** correctly load font on app start ([cd1c96f](https://github.com/wardellbagby/lyricistant/commit/cd1c96f481fea76d9e3f1e8810f44223286d3b3f))
* force preferences to refresh from platform when opened ([3a8aa2e](https://github.com/wardellbagby/lyricistant/commit/3a8aa2e6b13c5ac13ae2bfeecdccac2bacc9500c))
* **preferences:** don't clip preferences background on small screens ([1940ef0](https://github.com/wardellbagby/lyricistant/commit/1940ef010b03f04950317305351902b4b1664b4f))


### Features

* add ability to select file type to save lyrics as ([16d11be](https://github.com/wardellbagby/lyricistant/commit/16d11bef41998e4b3d571adffabd2ca8d9a01f41))



## [1.3.13](https://github.com/wardellbagby/lyricistant/compare/v1.3.12...v1.3.13) (2022-01-30)


### Bug Fixes

* **electron:** open preferences from app menu ([0d05c78](https://github.com/wardellbagby/lyricistant/commit/0d05c788070a52bb1951a6e137f0e6400bf7507c))
* **mobile:** allow closing the first launch dialog ([9904ca7](https://github.com/wardellbagby/lyricistant/commit/9904ca7e6604d763c8c9b3ce833c1dee7933114b))



## [1.3.12](https://github.com/wardellbagby/lyricistant/compare/v1.3.11...v1.3.12) (2022-01-29)


### Features

* add more info to about page and show it on first app launch ([0c4792b](https://github.com/wardellbagby/lyricistant/commit/0c4792ba2730b5b453cad6b6fe589dfd91c57000))
* **android:** support using hardware back button ([af193a1](https://github.com/wardellbagby/lyricistant/commit/af193a1759fba2bc79841d8d4350852ba4e2b66b))



## [1.3.11](https://github.com/wardellbagby/lyricistant/compare/v1.3.10+ios...v1.3.11) (2022-01-17)



## [1.3.10](https://github.com/wardellbagby/lyricistant/compare/v1.3.9...v1.3.10) (2022-01-16)



## [1.3.9](https://github.com/wardellbagby/lyricistant/compare/v1.3.8...v1.3.9) (2022-01-16)



## [1.3.8](https://github.com/wardellbagby/lyricistant/compare/v1.3.7...v1.3.8) (2022-01-14)


### Bug Fixes

* improve layout for larger text sizes ([ad45898](https://github.com/wardellbagby/lyricistant/commit/ad45898960aa84cfdfbd4237599b1812b91c6003))
* **ios:** remove overflow menu outline ([883b320](https://github.com/wardellbagby/lyricistant/commit/883b320c629ab51cf8a46dbaaeb8b1545fdbf48f))


### Features

* add more supported display sizes ([b6f002c](https://github.com/wardellbagby/lyricistant/commit/b6f002c3239d6cdfa73443fb7bdda9d752ccaace))



## [1.3.7](https://github.com/wardellbagby/lyricistant/compare/v1.3.6...v1.3.7) (2022-01-14)


### Bug Fixes

* save dialog not showing on fresh launch due to empty file history ([b57215f](https://github.com/wardellbagby/lyricistant/commit/b57215f94be1c5d7e17afee099f897cc703d875f))
* stop file history duplicating text on serialization round-trips ([78be7c8](https://github.com/wardellbagby/lyricistant/commit/78be7c81beeffdb9585c19299e5bf0a27a1cb396))



## [1.3.6](https://github.com/wardellbagby/lyricistant/compare/v1.3.5...v1.3.6) (2022-01-14)



## [1.3.5](https://github.com/wardellbagby/lyricistant/compare/v1.3.4...v1.3.5) (2022-01-14)


### Bug Fixes

* hide overflow menu on item click ([4c00afc](https://github.com/wardellbagby/lyricistant/commit/4c00afc823acc7b9a19a12b63c3b3504ebd8eb79))
* show cancel button on dialog when opening & saving files ([d2ec041](https://github.com/wardellbagby/lyricistant/commit/d2ec04125b563593d3d8f1dbaf1c8991f7ec6892))
* use legacy non-worker Web flow for non-Chrome and non-Firefox ([4c91e71](https://github.com/wardellbagby/lyricistant/commit/4c91e715744e9554207c4427c7638e70a50419f4))



## [1.3.4](https://github.com/wardellbagby/lyricistant/compare/v1.3.3...v1.3.4) (2022-01-13)


### Bug Fixes

* fix save dialog not showing ([58ca30c](https://github.com/wardellbagby/lyricistant/commit/58ca30c2aace2da7f6e5845838a924ee6ba88bec))



## [1.3.3](https://github.com/wardellbagby/lyricistant/compare/v1.3.2...v1.3.3) (2022-01-13)



## [1.3.2](https://github.com/wardellbagby/lyricistant/compare/v1.3.1...v1.3.2) (2022-01-13)



## [1.3.1](https://github.com/wardellbagby/lyricistant/compare/v1.3.0...v1.3.1) (2022-01-13)



# [1.3.0](https://github.com/wardellbagby/lyricistant/compare/v1.2.23...v1.3.0) (2022-01-13)


### Bug Fixes

* correctly set page background on theme change ([db78bf7](https://github.com/wardellbagby/lyricistant/commit/db78bf705d8132f8718f99f8227f15a4ff3a79f5))
* enforce unique offline generated rhymes ([723a6c1](https://github.com/wardellbagby/lyricistant/commit/723a6c144a648e2c6041f441daaef64c9b3bb2ca))
* **file history:** stop showing unsaved data dialog when there's no-op file history data ([aa6c4bd](https://github.com/wardellbagby/lyricistant/commit/aa6c4bdb40244bd2a88d6be58806d6c41be4adef))
* render Lyricistant in standards-compliant mode in browsers ([8865fca](https://github.com/wardellbagby/lyricistant/commit/8865fca2b87302239b02c94df9bb254557654470))
* **web:** fix log exporting on web ([e53c6ba](https://github.com/wardellbagby/lyricistant/commit/e53c6ba2df9f0a98f955896c1e67a894939131fa))
* **web:** re-add support for FileSystemHandles ([29bf7df](https://github.com/wardellbagby/lyricistant/commit/29bf7df80f07719d4e8c29a54d297f2df0d75424))
* **web:** stops showing error message when user cancels opening a file ([235994a](https://github.com/wardellbagby/lyricistant/commit/235994a1a27e747945d825fa4db86e75b40681fb))


### Features

* add in a new concept of "File history" ([7cc6e10](https://github.com/wardellbagby/lyricistant/commit/7cc6e10201e12967244698191d3db584f31247d8))
* add overflow when using small layout ([1b4882f](https://github.com/wardellbagby/lyricistant/commit/1b4882f9e56dad832ad32667a4e7f2d372807156))
* add ui for file history ([d17434c](https://github.com/wardellbagby/lyricistant/commit/d17434ceecdf712dcb0943f69aa916ea7be061f3))
* **android:** let preload fade to system palette colors ([aaea861](https://github.com/wardellbagby/lyricistant/commit/aaea861d45d97c81c219b76aff1613015bf4e82d))
* change default font to roboto ([04300d2](https://github.com/wardellbagby/lyricistant/commit/04300d25b0ec68498c7e0705e888e21f99751c43))
* decrease brightness of rhyme loading indicator ([0ebe780](https://github.com/wardellbagby/lyricistant/commit/0ebe780c3f0953556c7291328c383f9b90e584f9))
* **electron:** add support for new .lyrics format ([cf4e86d](https://github.com/wardellbagby/lyricistant/commit/cf4e86d8b8073f3df6d9dc9e07a46b26a6b2a042))
* **electron:** set as default handler for .lyrics files ([f61cbab](https://github.com/wardellbagby/lyricistant/commit/f61cbabe577ad1c22bdb0f6486a95fe15bba09d2))
* **file history:** start saving time info for file history ([cf72778](https://github.com/wardellbagby/lyricistant/commit/cf727787c9ca97636cc96abd1bf06c0066203899))
* **mobile:** add support for new .lyrics format ([6c9d7f3](https://github.com/wardellbagby/lyricistant/commit/6c9d7f3854d4382d3f74d33522c71c13e327e792))
* **offline rhymes:** add in more slang terms ([3946470](https://github.com/wardellbagby/lyricistant/commit/394647039014c83d54af115ea28492b587afcc41))
* **offline rhymes:** add in some common slang words ([0499be7](https://github.com/wardellbagby/lyricistant/commit/0499be79207fef87350f5c8d89b5f70b1cd4ec30))
* show fullscreen modal when loading or saving files to block input ([5f3d34b](https://github.com/wardellbagby/lyricistant/commit/5f3d34b0f8cd433f86ccf25e0d5565e4af7857d3))
* **web:** add support for FileSystemHandles to dropped files ([043b738](https://github.com/wardellbagby/lyricistant/commit/043b7387bbf692924e193bb2fd2c63fd2c66575b))
* **web:** add support for new .lyrics format ([5697e3b](https://github.com/wardellbagby/lyricistant/commit/5697e3b06becee746ee9f445a3a7f6cbd072ae08))
* **web:** move the platform web code into a web worker ([08302aa](https://github.com/wardellbagby/lyricistant/commit/08302aa1bd0ceac93a5a3f94de6fd6dd44081079))



## [1.2.23](https://github.com/wardellbagby/lyricistant/compare/v1.2.22+electron...v1.2.23) (2021-10-13)


### Bug Fixes

* **electron:** update electron-updater to 4.6.1, which fixse the tag download bug ([437f1ef](https://github.com/wardellbagby/lyricistant/commit/437f1efba5f3682478f6101cb3353691d795530f))



## [1.2.22](https://github.com/wardellbagby/lyricistant/compare/v1.2.21+android...v1.2.22) (2021-10-13)


### Bug Fixes

* **electron:** stop warning about failure to download updates when update doesn't support electron ([89f16bc](https://github.com/wardellbagby/lyricistant/commit/89f16bcd288e5791b16805ce6ce285f5166927bc))



## [1.2.21](https://github.com/wardellbagby/lyricistant/compare/v1.2.20+android...v1.2.21) (2021-10-13)



## [1.2.20](https://github.com/wardellbagby/lyricistant/compare/v1.2.19+web.android...v1.2.20) (2021-10-13)



## [1.2.19](https://github.com/wardellbagby/lyricistant/compare/v1.2.18...v1.2.19) (2021-10-13)


### Features

* **android:** support material you theme colors ([97d00bc](https://github.com/wardellbagby/lyricistant/commit/97d00bc813870a857158e6ccf505b22aae697511))
* **web:** add Android and iOS to the download dialog ([83ef198](https://github.com/wardellbagby/lyricistant/commit/83ef198378864b52aae0f50ed7cf635aecc71689))



## [1.2.18](https://github.com/wardellbagby/lyricistant/compare/v1.2.17...v1.2.18) (2021-10-06)


### Bug Fixes

* **rhyme drawer:** increase the height of the rhyme drawer for large devices ([acf851a](https://github.com/wardellbagby/lyricistant/commit/acf851a6cff9ce33feb1185dae88b97c1d825f28))
* **rhymes:** fix issue where duplicate rhymes would stick around forever ([5fd800c](https://github.com/wardellbagby/lyricistant/commit/5fd800cfc65db811bc542456bc1fe816b19eea1b))



## [1.2.17](https://github.com/wardellbagby/lyricistant/compare/v1.2.16...v1.2.17) (2021-10-04)



## [1.2.16](https://github.com/wardellbagby/lyricistant/compare/v1.2.15...v1.2.16) (2021-10-03)


### Bug Fixes

* **electron:** properly handles errors retrieving changelog ([c85ddad](https://github.com/wardellbagby/lyricistant/commit/c85ddad27444287916e3a0a96cebfa63151cb104))
* **electron:** shows the version instead of the release name notes for updates ([ba3e39c](https://github.com/wardellbagby/lyricistant/commit/ba3e39c7fa66d32752ae63b732cf042308ebefde))
* **rhyme drawer:** center the rhyme list with the header ([eaeaffc](https://github.com/wardellbagby/lyricistant/commit/eaeaffc924b1ee69e74a343faed928fb391632b0))
* **rhymes:** changes rhyme list to stop overflow at certain widths and heights ([ac6fd9b](https://github.com/wardellbagby/lyricistant/commit/ac6fd9b6712cc3b8216b5439ea4dd14e7eda283a))


### Features

* **electron:** shows the release notes as the changelog when updating ([02e986b](https://github.com/wardellbagby/lyricistant/commit/02e986bee369d9296cd05e5af2a30229c30c284e))



