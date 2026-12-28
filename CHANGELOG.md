# Changelog

All notable changes to Learnia are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0](https://github.com/diegoquinfa/learnia/compare/v0.4.1...v0.5.0) (2026-12-28)


### Features

* add licensed example files to import ([351bb8c](https://github.com/diegoquinfa/learnia/commit/351bb8c40eef86f14da1497d19dc6b58e4214ea6))
* **api:** export, preview and install course packages ([d88d0dc](https://github.com/diegoquinfa/learnia/commit/d88d0dc109320f7cd3b61c4f158d1db7e1fd02b4))
* **api:** export, preview and install course packages ([83ed64e](https://github.com/diegoquinfa/learnia/commit/83ed64e04a92901bf642cdc45182734a585514a5))
* **api:** show the credits of imported courses and programs ([5b2675d](https://github.com/diegoquinfa/learnia/commit/5b2675dd85e342254990f82d6850e28fb7c8fcf9))
* **db:** store course package receipts and source keys ([c8e0b97](https://github.com/diegoquinfa/learnia/commit/c8e0b9785b28b1597b075d4d6206608a2846e82a))
* **domain:** add the course and program file format ([c104e9f](https://github.com/diegoquinfa/learnia/commit/c104e9f72568070e0885ebdd0ac93d4faa4abb2e))
* **domain:** add the course and program package contract ([1ba9e7b](https://github.com/diegoquinfa/learnia/commit/1ba9e7b6a99401452b4954b8029d398c540ce5b6))
* **web:** ask before loading images from other sites ([10ac95c](https://github.com/diegoquinfa/learnia/commit/10ac95cfbf89cdedcc7357a65462df37198d5a53))
* **web:** ask before loading images from other sites ([d99838e](https://github.com/diegoquinfa/learnia/commit/d99838ea650bbfb0502d473945fa7c30be8afe6d))
* **web:** export courses and programs and show their credits ([89c1249](https://github.com/diegoquinfa/learnia/commit/89c1249f833f853cb6e0c52a086305f9f079543a))
* **web:** export courses and programs with their credits ([eff960b](https://github.com/diegoquinfa/learnia/commit/eff960b8134cd79040a470e8c2e37dd06e460f23))
* **web:** import courses and programs from a file ([8d455a3](https://github.com/diegoquinfa/learnia/commit/8d455a35b1d9a3c8230b1ce938b028c96a3ff557))
* **web:** import courses and programs from a file ([b24e0c9](https://github.com/diegoquinfa/learnia/commit/b24e0c9faa56ded302947ee8ea24d4070d804943))


### Bug Fixes

* **api:** answer a program retry with the courses it installed ([8ec2d1e](https://github.com/diegoquinfa/learnia/commit/8ec2d1e571a8f52e028c5fcaa36f3d510f6d2a81))
* **api:** keep credits after a program is deleted and recheck duplicates on install ([21607f7](https://github.com/diegoquinfa/learnia/commit/21607f743fb421bbed4c7bac156feeb6e1a4bbcd))
* **api:** keep one receipt per install id across courses and programs ([899f8e6](https://github.com/diegoquinfa/learnia/commit/899f8e6a3823bd04003a66db318389d248b21941))
* **api:** keep the credits of a course imported inside a program ([5c8429b](https://github.com/diegoquinfa/learnia/commit/5c8429bfe00ac20c513c955d5ab4d8e2b1952fed))
* **domain:** close package validation gaps found in review ([e07c0d0](https://github.com/diegoquinfa/learnia/commit/e07c0d002b7258c86f1224b461df3b36932e3390))
* **web:** ask before loading images whose address omits the slashes ([36e9338](https://github.com/diegoquinfa/learnia/commit/36e93382e7c60e76c2f22e9eb11ee93eeb5b6ea7))
* **web:** list every site of a file and say when a program cannot be exported ([be773bb](https://github.com/diegoquinfa/learnia/commit/be773bb869329d90bc7df3e8f10a81e6f80f3f74))
* **web:** read long references of a file as the reader does ([ac9d968](https://github.com/diegoquinfa/learnia/commit/ac9d9687a98cd64a117c7ab2341fe12722a0849c))


### Code Refactoring

* **web:** move a helper out of the export form ([c6868bf](https://github.com/diegoquinfa/learnia/commit/c6868bf6072c7a041690bb39bb092136482e4b14))

## [0.4.1](https://github.com/diegoquinfa/learnia/compare/v0.4.0...v0.4.1) (2026-12-27)


### Bug Fixes

* **ai:** make usage analytics easier to read and stop showing unpriced usage as free ([394aa8f](https://github.com/diegoquinfa/learnia/commit/394aa8fccce1266d5fed5cb488f8ad9f62c6aead))

## [0.4.0](https://github.com/diegoquinfa/learnia/compare/v0.3.0...v0.4.0) (2026-12-27)


### Features

* **ai:** add hourly AI usage analytics ([c304012](https://github.com/diegoquinfa/learnia/commit/c304012aebc9aa4893113e1b6bb6d03087186adc))
* **ai:** add hourly AI usage analytics ([50b66af](https://github.com/diegoquinfa/learnia/commit/50b66af4c0483ca25c124d82d3ca33f42762f359))
* **ai:** instruct original tutor examples and proactive memory capture ([b74d0cd](https://github.com/diegoquinfa/learnia/commit/b74d0cd1a38f21e26ec45a129331aca643c63705))
* **ai:** instruct original tutor examples and proactive memory capture ([9609417](https://github.com/diegoquinfa/learnia/commit/9609417193c6f2960f308e819b84e8c8b7c8125e))
* **tutor:** add account name context and conversational preference onboarding ([a304936](https://github.com/diegoquinfa/learnia/commit/a3049368db2b9e92c2aa22e66fb93bf3e045acd1))
* **tutor:** add account name context and conversational preference onboarding ([7db4741](https://github.com/diegoquinfa/learnia/commit/7db47417a42b85da0386a6e6ae1b88bd9a026018))


### Bug Fixes

* **ai:** count conversations once, reject bad dates and list every user in usage reports ([362d066](https://github.com/diegoquinfa/learnia/commit/362d0666868d626ec7513f94d13d841a9a82409d))
* **tutor:** name the memory button only when it is shown ([ce47814](https://github.com/diegoquinfa/learnia/commit/ce478144b12372a198f85b53ac228609ea52bb06))

## [0.3.0](https://github.com/diegoquinfa/learnia/compare/v0.2.0...v0.3.0) (2026-12-26)


### Features

* **tutor:** explain memory in the chat while it is off ([0a582ac](https://github.com/diegoquinfa/learnia/commit/0a582ac1fcd376064347cdad0a56941d79d7ae70))
* **tutor:** explain memory in the chat while it is off ([143f93d](https://github.com/diegoquinfa/learnia/commit/143f93d18c1cbf2599415511b6e489adb12c721e))
* **tutor:** explain memory in the chat while it is off ([932e9bb](https://github.com/diegoquinfa/learnia/commit/932e9bb56500a5ea1fd9e13916b94f03ca5bfdcc))

## [0.2.0](https://github.com/diegoquinfa/learnia/compare/v0.1.0...v0.2.0) (2026-12-25)


### Features

* **adapt:** add adaptive plan/skip API routes and review prompt integration ([52952d7](https://github.com/diegoquinfa/learnia/commit/52952d716d4bcdfc81827567edacf413a030ecfa))
* **adapt:** add adaptive review card with skip, diagnostic CTA, and i18n ([d46ea67](https://github.com/diegoquinfa/learnia/commit/d46ea675624046febd1f72bfd4dbe1a45b298833))
* **adapt:** add adaptive spaced-repetition domain engine and review_skips schema ([955d241](https://github.com/diegoquinfa/learnia/commit/955d241773477d80ee75e817573e48c11cf39241))
* **ai:** configure custom providers and load model suggestions in the web app ([09b8316](https://github.com/diegoquinfa/learnia/commit/09b831625c567e026b1bb6426643bd9acd31bdca))
* **ai:** ground tutor turns in bounded learner-visible lesson content ([251c40a](https://github.com/diegoquinfa/learnia/commit/251c40a1873345d781b4a8ff24a38da31aedf83b))
* **ai:** list each provider's models live for the typed or stored key ([4bc3df5](https://github.com/diegoquinfa/learnia/commit/4bc3df5e50476ccf3318d34e3d4ac1167d3d1d8a))
* **ai:** store a custom base URL for OpenAI, Anthropic, and Gemini compatible providers ([e905fb6](https://github.com/diegoquinfa/learnia/commit/e905fb61af0c880e98f35beab77dee7149352e6b))
* **ai:** support OpenCode Go chat sessions and model discovery ([8052d14](https://github.com/diegoquinfa/learnia/commit/8052d144ced4020030ec40339e2ab43a08d52954))
* **ai:** verify lesson passages and return tutor source locators ([b618f8e](https://github.com/diegoquinfa/learnia/commit/b618f8eb46c1052b41b37f0bf9c8eb06977644db))
* **ai:** write course drafts in the background with Workflows ([567a8a9](https://github.com/diegoquinfa/learnia/commit/567a8a93a43e91711bda1cfd95632e12db90df9f))
* **api:** add programs API and program invites ([4a01f45](https://github.com/diegoquinfa/learnia/commit/4a01f45d30a40cb20a12a27df6b08b680da588d4))
* **api:** report lesson state, recent activity and quizzes to review in the overview ([92f79c3](https://github.com/diegoquinfa/learnia/commit/92f79c3af657927f6e2272ba93885a64ae131c54))
* **db:** add programs with live course access ([d8fe969](https://github.com/diegoquinfa/learnia/commit/d8fe969fc292d6a928d4019dec4e5d58b22f7e39))
* **learning:** compare quiz attempts question by question ([dbc45b6](https://github.com/diegoquinfa/learnia/commit/dbc45b65b02d4763ba4a0d19c02a183a7816109e))
* **learning:** connect lesson passages to the contextual tutor ([82c05ea](https://github.com/diegoquinfa/learnia/commit/82c05ead0f1ad1056745873481b6023b501466b3))
* **learning:** edit courses on their own page ([ee71975](https://github.com/diegoquinfa/learnia/commit/ee719756ac722f34a8b120d5a97a622ec3ac9767))
* **learning:** edit courses on their own page ([affc70c](https://github.com/diegoquinfa/learnia/commit/affc70c33ee9c3d0d7168f0afc1c3d06a6e78f69))
* **learning:** edit lessons and quizzes where they are read ([a63d8a5](https://github.com/diegoquinfa/learnia/commit/a63d8a5d7c2787f460190dcfdb41234de14448e7))
* **learning:** edit lessons and quizzes where they are read ([3295d33](https://github.com/diegoquinfa/learnia/commit/3295d330b9e3185a76454409165710e01d7f1cfb))
* **learning:** edit programs as a path of courses ([44c2ae1](https://github.com/diegoquinfa/learnia/commit/44c2ae1fa3e4e800a44f64f3fc44a5fb6d29bf79))
* **learning:** edit programs as a path of courses ([7f1d7c5](https://github.com/diegoquinfa/learnia/commit/7f1d7c5f4bb525d7c42017f6e586e8f390e19c31))
* **learning:** group courses by program with total progress ([4a5df19](https://github.com/diegoquinfa/learnia/commit/4a5df191d92adf5f594c4d1d399174e08d662648))
* **learning:** integrate tutor recovery with verified lesson focus ([820ec26](https://github.com/diegoquinfa/learnia/commit/820ec2696ba5b7f4626caff23452d13d154ec977))
* **learning:** integrate tutor sources with lesson passage actions ([2ffcca9](https://github.com/diegoquinfa/learnia/commit/2ffcca9ac24e3cc810bc6b4a87d49facf0f2d02a))
* **learning:** keep verified passages with tutor turns and retries ([3d143ab](https://github.com/diegoquinfa/learnia/commit/3d143ab447a7e6b12ca81f80503667c61071c600))
* **learning:** lay out the course page as a sticky summary beside a numbered syllabus ([1b4e0f6](https://github.com/diegoquinfa/learnia/commit/1b4e0f6dbed0b04ad2bffba6eb44008b07422af8))
* **learning:** lead each program in Courses with its current course ([e4dbbf7](https://github.com/diegoquinfa/learnia/commit/e4dbbf7a03c56ce8fb24d7873e7de4bb288f5dc4))
* **learning:** merge Studio into a redesigned Courses ([bd0fbcf](https://github.com/diegoquinfa/learnia/commit/bd0fbcf7df274d83f8477405e2eb492325e7845f))
* **learning:** merge the Studio list into Courses ([1b2a1d2](https://github.com/diegoquinfa/learnia/commit/1b2a1d27bd2f003b9128f920643fddfc8c527e71))
* **learning:** offer tutor actions and notes on lesson passages ([a84136e](https://github.com/diegoquinfa/learnia/commit/a84136e7f19b46aa044207a0ff46219f765b7115))
* **learning:** read lessons with a margin outline and a working breadcrumb ([ee67954](https://github.com/diegoquinfa/learnia/commit/ee6795495b3680997763909fd23312aff2c0e01c))
* **learning:** redesign lesson margin as a study desk with a mobile dock ([6c94d97](https://github.com/diegoquinfa/learnia/commit/6c94d97630c688c977f8276a2df03da57c37f629))
* **learning:** redesign My Learning with course plates ([8d70c3a](https://github.com/diegoquinfa/learnia/commit/8d70c3a490dfac5478005481deea28c8c26b81db))
* **learning:** redesign the course page as a map and a path ([2e9ac29](https://github.com/diegoquinfa/learnia/commit/2e9ac29d3fdc48f9312bec1d03cdaf7fa9d06cfd))
* **learning:** redesign the learning screens and standardize sections ([154cf55](https://github.com/diegoquinfa/learnia/commit/154cf551289a2349af6b704d6a991208b198cbd9))
* **learning:** show courses as numbered program paths ([0dfcea4](https://github.com/diegoquinfa/learnia/commit/0dfcea4fb6ec945c9a5b3c3b326ca2bd8421e573))
* **learning:** show progress as course plates and bring rhythm and review to My Learning ([5ccdd30](https://github.com/diegoquinfa/learnia/commit/5ccdd30ae4be0ab6619bae6755092c6807155557))
* **learning:** start a course on its own page ([430a0e5](https://github.com/diegoquinfa/learnia/commit/430a0e5a625c9bd566a957b883f198821864541a))
* **learning:** start a course on its own page ([14711db](https://github.com/diegoquinfa/learnia/commit/14711dbff8da7ea7b7a13822fd36ec1fe9ea90ee))
* **learning:** take quizzes one question at a time ([c8f3092](https://github.com/diegoquinfa/learnia/commit/c8f3092540760e0bba0d206157723a57e9dbe136))
* **learning:** turn My Learning into a study desk with a continue card and up-next queue ([c2cd48c](https://github.com/diegoquinfa/learnia/commit/c2cd48c46101a4f686827591022188c1ed544447))
* **learning:** turn the course page into a ring map beside a lesson path ([c26e0f8](https://github.com/diegoquinfa/learnia/commit/c26e0f82efa665e05846a009ca11c64159749feb))
* **learning:** welcome learners with lesson-specific tutor actions ([fb0d53c](https://github.com/diegoquinfa/learnia/commit/fb0d53c6d243cca9fe9341a38014f7add705320b))
* **mcp:** add program tools ([a01308f](https://github.com/diegoquinfa/learnia/commit/a01308f8144853a7bc7a7bb9cb9ceaaab715963b))
* **memory:** add memory module, resumable lesson threads, and bounded AI recall ([7c1ad6b](https://github.com/diegoquinfa/learnia/commit/7c1ad6b5e59b006ca67c732cd106d786dfda4244))
* **memory:** add pure memory domain policies, tutor threads, and db schema ([57fb591](https://github.com/diegoquinfa/learnia/commit/57fb5913a3733710666fec31abb83dc2f7bab332))
* **memory:** add resumable tutor threads and memory controls UI ([7d2cc97](https://github.com/diegoquinfa/learnia/commit/7d2cc97dcab52d11f9631e2353930a557463034a))
* **memory:** cap notes at 50 and skip identical ones ([651bf1d](https://github.com/diegoquinfa/learnia/commit/651bf1d93c17c2c788399966613af98c01e62e29))
* **memory:** require learner confirmation while automatic capture is off ([9d7f6ee](https://github.com/diegoquinfa/learnia/commit/9d7f6eec8f56f095588879e90eb5580acdcf57c0))
* **memory:** show the automatic capture switch ([b9087a7](https://github.com/diegoquinfa/learnia/commit/b9087a7888ae172e3651fd6a4fc1d06f9544edf4))
* organize courses into programs ([6737530](https://github.com/diegoquinfa/learnia/commit/6737530a89ca60b0abda2bcf67d969cf94605eb7))
* **practice:** add domain exercise contracts, hint policy, and db schema ([d919eb4](https://github.com/diegoquinfa/learnia/commit/d919eb49b3a4bad93e2704c22bbcac09133a858f))
* **practice:** add in-thread practice, assess, review exercises, and note/card actions ([8a08cf9](https://github.com/diegoquinfa/learnia/commit/8a08cf9e9655dae7054f895e821560013f5eb981))
* **practice:** add practice evidence, flashcards, note append, and tutor activity modes ([2719100](https://github.com/diegoquinfa/learnia/commit/271910076fc73fe8b84de5907014f98f588080b7))
* **practice:** auto-send exercise submission to tutor for seamless continuation ([ca3fe1d](https://github.com/diegoquinfa/learnia/commit/ca3fe1df8e20e87cce021447f4687c407f216e9a))
* **settings:** let super admins change the shared model without re-entering the key ([a2ce609](https://github.com/diegoquinfa/learnia/commit/a2ce609240b57f6eb4532e41e4cf86d57a78d29d))
* **studio:** add a markdown editor setup that keeps what lessons already say ([b02c48e](https://github.com/diegoquinfa/learnia/commit/b02c48e02ccbb66077afa468dcacfb031c88a6d5))
* **studio:** add a visual lesson editor ([87dfb87](https://github.com/diegoquinfa/learnia/commit/87dfb872dec865d175a3000846c259d3c40b5ce8))
* **studio:** edit lessons visually and keep unsaved drafts in the browser ([a89f32b](https://github.com/diegoquinfa/learnia/commit/a89f32bf2303765c72bc12ac983ad409abfbef50))
* **studio:** follow, review and publish the lessons the AI writes ([e1db60c](https://github.com/diegoquinfa/learnia/commit/e1db60c62b2ae5af6708e75b0579f6ccf46becfc))
* **studio:** give the AI a course brief and lesson objectives ([4c02ddc](https://github.com/diegoquinfa/learnia/commit/4c02ddc002d16420d9de48042880c54462216cb0))
* **studio:** review each AI lesson before writing its quiz ([02102c0](https://github.com/diegoquinfa/learnia/commit/02102c0feeeb9bc1ded9edaca76445281dc9f940))
* **studio:** write whole courses with AI in the background ([0be95ad](https://github.com/diegoquinfa/learnia/commit/0be95adee9d109e563ae36756bd84ea480c43894))
* **tutor:** add bounded context window, conversation resume, and remember tool ([5c9333a](https://github.com/diegoquinfa/learnia/commit/5c9333aabe829b962fc5c094663d859496008c7f))
* **tutor:** conversation memory, learner consent and shared model setting ([e86088b](https://github.com/diegoquinfa/learnia/commit/e86088b88f21b65d75e1144f701059258e0ecdac))
* **web:** manage programs in Studio and accept program invites ([fcb582f](https://github.com/diegoquinfa/learnia/commit/fcb582f7c49582035dbc7a565e829a8b1280083c))


### Bug Fixes

* **adapt:** normalize concepts, scope skips, harden prompt, and fix plan cache ([a65142c](https://github.com/diegoquinfa/learnia/commit/a65142c73fe1c735570803349ead2e153ef9f3b3))
* **ai:** keep OpenCode Go sessions stable for Studio drafts ([117a63d](https://github.com/diegoquinfa/learnia/commit/117a63d26f71b57619f6160497e4cdce48e0dee2))
* **ai:** use Worker-compatible redirect handling for OpenCode Go ([b3c0b86](https://github.com/diegoquinfa/learnia/commit/b3c0b86c6912b13df58e6291fc465e3be61100c6))
* **api:** expose program access in course lists and spare the creator's invite uses ([b00d4f1](https://github.com/diegoquinfa/learnia/commit/b00d4f1502aa9e422748fcd0effbb2918de0cf80))
* **learning:** add semantic memory topics, course overrides, and disclosures ([9b998b0](https://github.com/diegoquinfa/learnia/commit/9b998b083733762c53e238cfe8e75b195d62074d))
* **learning:** preserve tutor retry style and identify interrupted answers ([954ce91](https://github.com/diegoquinfa/learnia/commit/954ce91c90cdfd2f8286727ac70b678e02957364))
* **learning:** synchronize tutor thread restore, rotation, and paging ([0a462cd](https://github.com/diegoquinfa/learnia/commit/0a462cdcffb3c9c7ea7a83bda12306c114e8face))
* **memory:** add bilingual filters, normalized recall, and prompt budgets ([287fff2](https://github.com/diegoquinfa/learnia/commit/287fff2d68bd73a74576065dd797d59dc8c55f38))
* **memory:** close the turn-conflict and settings write races ([728f9a3](https://github.com/diegoquinfa/learnia/commit/728f9a30bdce7d738aaec10e648a641ea6e7193e))
* **memory:** commit revision-checked writes and enforce scoped preferences ([d7b6a9d](https://github.com/diegoquinfa/learnia/commit/d7b6a9d26fc97adbbc3f8f9d3a4a844c843ee01a))
* **memory:** drop summaries on forget and offer to delete lesson history ([0204e80](https://github.com/diegoquinfa/learnia/commit/0204e80c70578f300e9d98a804c0a1173b2c4496))
* **memory:** harden thread turn conflicts, delete retries, and archived paging ([6c91ecb](https://github.com/diegoquinfa/learnia/commit/6c91ecb6ba74d26a0ba1b441f88b9d96310dfab5))
* **memory:** never revive a past expiry and hash the tutor event key ([13a08c3](https://github.com/diegoquinfa/learnia/commit/13a08c357c559a38eccc8c09961f471454a0138d))
* **memory:** retain acknowledged events until their memory is forgotten ([a9cd5e8](https://github.com/diegoquinfa/learnia/commit/a9cd5e89d658cb63896aa73cd36843ccedf19e68))
* **memory:** serialize lesson thread appends and retire stale conversations ([5202826](https://github.com/diegoquinfa/learnia/commit/52028264f96186ade1313cce40063f6332b48c9f))
* **practice:** close assess/stream leaks, hydrate state, localize copy, and add cards viewer ([d647255](https://github.com/diegoquinfa/learnia/commit/d647255e6fa9cd5aed51a97a9b612c7c11251a37))
* **practice:** hide unclosed exercise blocks during streaming and cap event IDs ([f786e21](https://github.com/diegoquinfa/learnia/commit/f786e21f795361750788cc00c6ca9d4fbfb1d1fc))
* **practice:** normalize LLM exercise payloads and specify exact prompt fields ([01b4ca5](https://github.com/diegoquinfa/learnia/commit/01b4ca52281ecdf20c996a681f136faefa64d176))
* **studio:** keep lesson text backed up before drafts had a run ([0f78a9c](https://github.com/diegoquinfa/learnia/commit/0f78a9c6aa7cc74c8ec773b08d17807c154b44e4))
* **studio:** keep links, blank lines and drafts intact in the lesson editor ([8dce097](https://github.com/diegoquinfa/learnia/commit/8dce097222f816bd5c704a7bf38b0f9011828de1))
* **studio:** keep the author's edits when publishing AI drafts ([187a5c4](https://github.com/diegoquinfa/learnia/commit/187a5c446213458deb2f6618d2d607a458a61ebe))
* **studio:** leave literal asterisks alone in the lesson editor ([e3e234b](https://github.com/diegoquinfa/learnia/commit/e3e234be7bfe6a3450b1964ca3747a44e8931e03))
* **studio:** protect drafts and bold text in the lesson editor ([9bcbd46](https://github.com/diegoquinfa/learnia/commit/9bcbd466749a6dab685c2f41f70e11e354eaab4f))
* **studio:** publish only the AI draft the author read ([fc5580d](https://github.com/diegoquinfa/learnia/commit/fc5580daa8069a278e73bb7277cef4d5253ff278))
* **studio:** stop listing the same courses twice for super admins ([2119f5b](https://github.com/diegoquinfa/learnia/commit/2119f5b4de51961a628dd0c42fcebe33f7ed7573))
* **tutor:** save stated preferences and compact tutor prompts ([da67fc0](https://github.com/diegoquinfa/learnia/commit/da67fc0d65fef55da910b476a4af262e15fea552))
* **tutor:** show a tool-using reply once and stop announcing unsaved memories ([b251540](https://github.com/diegoquinfa/learnia/commit/b251540c7919e9d51592cc9e17a472dbdb8de5f6))
* **tutor:** store replies that used a tool and save re-chosen preferences ([c2af73f](https://github.com/diegoquinfa/learnia/commit/c2af73f2cd6d1cded24d6fdd6e29e6fc6c552ef2))
* **web:** apply local D1 migrations before starting dev server ([87785a1](https://github.com/diegoquinfa/learnia/commit/87785a1e3696f7ebc0392be67e798e4dbf2026b6))
* **web:** keep trusted origins and preview working locally under cf ([0ed6d6c](https://github.com/diegoquinfa/learnia/commit/0ed6d6ca9f537551f928ac838fdd4435749ebb92))


### Code Refactoring

* **learning:** retire the Studio routes ([642836d](https://github.com/diegoquinfa/learnia/commit/642836d71044babb79f54767fac5caacd4130a5a))
* **learning:** retire the Studio routes ([171da8f](https://github.com/diegoquinfa/learnia/commit/171da8ff70238cefc87024260932642be8c7f508))
* **memory:** show one memory list and reveal options only when needed ([a4d7f6b](https://github.com/diegoquinfa/learnia/commit/a4d7f6bfd66a16976cc894fe6dbd55e4cb621e13))
* **tutor:** declutter the chat and simplify the memory panel ([022f381](https://github.com/diegoquinfa/learnia/commit/022f3811bd8cae05f69e3ca67b069adb68d1aa4c))
* **tutor:** give the conversation more room in the lesson panel ([6553458](https://github.com/diegoquinfa/learnia/commit/65534582fd677c7d00c5bfaf6cb8018d502619dd))
* **web:** render Markdown and code with TanStack ([3322a5c](https://github.com/diegoquinfa/learnia/commit/3322a5c70344c0476ccfcd210a55e7d11f38a5a2))
* **web:** render Markdown and code with TanStack Markdown and Highlight ([04621a7](https://github.com/diegoquinfa/learnia/commit/04621a74e9cc1554191b7c521d315fe98cdbeab8))
* **web:** stack every section heading above its content without numbers ([0d3301b](https://github.com/diegoquinfa/learnia/commit/0d3301b953319061e6aecb4b13cf0a9b547f1754))

## [0.1.0] - 2026-12-02

### Added

- **Authentication & RBAC:** Better Auth backend on Cloudflare D1 with first-run `super_admin` setup, `/api/me` capabilities, open or invite-only registration, and two-level RBAC (instance role + course role).
- **Unified Invitations:** Instance and course invite lifecycle with atomic use reservation, expiration, revocation, and acceptance flow.
- **Course Authoring & Studio:** Course, module, lesson, and quiz CRUD with atomic outline reordering, quiz deletion, member management, and in-app read-only AI drafting.
- **Learning Workspace:** Course overview, lesson reader, personal lesson notes, graded quiz attempts with stored history, and in-app Socratic/Q&A AI tutor.
- **AI Configuration & Encryption:** Per-user BYOK and instance-level AI provider configuration encrypted at rest with AES-GCM, supporting model updates without retyping stored keys.
- **External MCP Server:** 12 shared TanStack AI tools exposed over `/api/mcp` behind Better Auth OAuth 2.1 with PKCE dynamic client registration, consent screen, and `/.well-known/*` discovery routes.
- **Internationalization & OpenAPI:** Paraglide JS (`en`/`es`) typed message and error catalogs, plus OpenAPI + Scalar API reference.
- **Release Automation & CI:** GitHub Actions CI (`test`, `check-types`, `lint`, `build`) and `release-please` automated SemVer releases.

### Changed

- **Frontend Architecture:** Standardized `apps/web/src/features/` into `api/` (`*.keys.ts`, `*.queries.ts`, colocated tests), `components/`, `lib/`, and `hooks/`, moved route pages directly into `apps/web/src/routes/`, and promoted shared UI (`ConfirmDialog`, `CopyField`), invite, and AI seams into `apps/web/src/shared/`.

### Fixed

- **Cache & UI Seams:** Fixed course invite cache invalidation, replaced unscoped Studio query invalidation with targeted key prefixes, guarded clipboard access on non-secure contexts, and hardened keyboard focus, double-submit protection, and HTTP/MCP validation envelopes.
