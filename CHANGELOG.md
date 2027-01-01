# Changelog

All notable changes to this project are documented here, generated automatically from the [Conventional Commits](https://www.conventionalcommits.org/) by [semantic-release](https://github.com/semantic-release/semantic-release).

## [1.33.36](https://github.com/maxgfr/ultraeval/compare/v1.33.35...v1.33.36) (2027-01-01)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([64e54a4](https://github.com/maxgfr/ultraeval/commit/64e54a4f3351eec501ddfe32f8dab5cd19e1abc2))

## [1.33.35](https://github.com/maxgfr/ultraeval/compare/v1.33.34...v1.33.35) (2026-12-28)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([d36dd17](https://github.com/maxgfr/ultraeval/commit/d36dd172f04bff32b8cb420625c054b49522a5e5))

## [1.33.34](https://github.com/maxgfr/ultraeval/compare/v1.33.33...v1.33.34) (2026-12-25)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([6bc6cf5](https://github.com/maxgfr/ultraeval/commit/6bc6cf52d64e8d371571cef53f09dcd0ee5077ce))

## [1.33.33](https://github.com/maxgfr/ultraeval/compare/v1.33.32...v1.33.33) (2026-12-24)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([cbc7a18](https://github.com/maxgfr/ultraeval/commit/cbc7a18a222899d33ea49fa5890de8c9b5d1681f))

## [1.33.32](https://github.com/maxgfr/ultraeval/compare/v1.33.31...v1.33.32) (2026-12-24)

### Bug Fixes

* **backlog:** keep the closed tasks when the backlog is built again ([2cba4fc](https://github.com/maxgfr/ultraeval/commit/2cba4fc260f5436716707d7c1dfb4a48483dfcf4))
* **mcp:** refuse "Origin: null" unless it is allowed ([bd06026](https://github.com/maxgfr/ultraeval/commit/bd06026f37c47a40d1ffc7dbb2299f610ac401fd))

## [1.33.31](https://github.com/maxgfr/ultraeval/compare/v1.33.30...v1.33.31) (2026-12-24)

### Bug Fixes

* **backlog:** chain two tasks on one file when its path is spelled two ways ([c56d80d](https://github.com/maxgfr/ultraeval/commit/c56d80d82d62e9c342033d7c219dc82799aa54e3))
* **benchmark:** leave an experiment untouched when its import is refused ([ff2637d](https://github.com/maxgfr/ultraeval/commit/ff2637dc93d968f97392d07669734fb9fbedc214))
* **check:** know the changed files of a target that is a folder of its repository ([853d157](https://github.com/maxgfr/ultraeval/commit/853d157e439b4b417a336ba3f46a3f020251f026))
* **compare:** count a second finding that shares the title of a known one ([1fad7b1](https://github.com/maxgfr/ultraeval/commit/1fad7b188f45405dac1984609a364cdcea50511f))
* **compare:** refuse the one-shot score a run kept after its upgrade ([ede0db3](https://github.com/maxgfr/ultraeval/commit/ede0db3dd5183223fd255d07989f73693db424e8))
* **mcp:** read the target of the run, not the folder the server runs in ([6844aea](https://github.com/maxgfr/ultraeval/commit/6844aea709040b21e650b0a0f5376e4d92a2dcd8))
* **sarif:** write a file name with a hash, a percent or a space as a URI ([2ce5405](https://github.com/maxgfr/ultraeval/commit/2ce5405ba52aa7ef303fb8492846a17b514fc49d))
* **score:** give one voice to a judge recorded twice under one lens ([27f1042](https://github.com/maxgfr/ultraeval/commit/27f10421ac520a5c8f1a94e59ff064823434adce))
* **score:** keep the ledger readable when its last line was left open ([4f9e117](https://github.com/maxgfr/ultraeval/commit/4f9e1179b0949f201897eb85ad34043bd7995062))
* **verify-fix:** keep the tasks closed while the command was running ([42c5ae5](https://github.com/maxgfr/ultraeval/commit/42c5ae5dfa50ff70d09ee33849c57ad3f1c3ee97))
* **verify:** count a trap missing from the verdicts file as not graded ([359665f](https://github.com/maxgfr/ultraeval/commit/359665f7428caa79e972ab8b7ecfd994933ab9e6))
* **verify:** forget the traps of a worklist that was replaced ([cde35f4](https://github.com/maxgfr/ultraeval/commit/cde35f4d8f1f56b6f324b7bb4349be3662f52e41))
* **verify:** ignore the support of a place the finding does not cite ([8df0686](https://github.com/maxgfr/ultraeval/commit/8df0686d55f3db312d59c83952e5e4aa98daf49e))
* **verify:** keep the verdicts written under another key when the worklist is made again ([a27d68a](https://github.com/maxgfr/ultraeval/commit/a27d68adbe1822203707149f80a014d50f543c17))
* **verify:** never let an old worklist vouch for a claim edited since ([13b34fb](https://github.com/maxgfr/ultraeval/commit/13b34fb818c54ac9bcc8a0d23f6c637c75608ac7))

## [1.33.30](https://github.com/maxgfr/ultraeval/compare/v1.33.29...v1.33.30) (2026-12-23)

### Bug Fixes

* **engine:** update shared engines and maintenance tool ([95859fc](https://github.com/maxgfr/ultraeval/commit/95859fc74f60af02499d4bff6613c1aaa7bcd7aa))

## [1.33.29](https://github.com/maxgfr/ultraeval/compare/v1.33.28...v1.33.29) (2026-12-22)

### Bug Fixes

* count a crashed run as a crash even when it is over budget ([e8cb3d5](https://github.com/maxgfr/ultraeval/commit/e8cb3d5e2ee6145eeed66e580e4765d9f67e5468))
* fail the comparison gate on a worse severity or a broken record ([c2a17c5](https://github.com/maxgfr/ultraeval/commit/c2a17c53ab27cc169bdfb3691288f88b37efba8f))
* give every task its own RED test and run it ([52a4e05](https://github.com/maxgfr/ultraeval/commit/52a4e0552290ca28484e9cd215caeb0e55f206e8))
* make the P0 score probe able to fail ([0624369](https://github.com/maxgfr/ultraeval/commit/06243691735c1d04f9f0483e4e28a7f27e6d3c20))
* never count a missing, partial or broken record as a pass ([914802f](https://github.com/maxgfr/ultraeval/commit/914802fb8f5eef7b4b1a7c280c8c13989c832a73))
* refuse to rejudge into a folder that holds a run ([8ed3f23](https://github.com/maxgfr/ultraeval/commit/8ed3f23533efcd9689396aa65028552bc55ada11))
* send an --eco run to its runbook in status ([26cb23c](https://github.com/maxgfr/ultraeval/commit/26cb23c37e5fb19e219bca1b34b233a157f8ae36))

## [1.33.28](https://github.com/maxgfr/ultraeval/compare/v1.33.27...v1.33.28) (2026-12-22)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([bb6db5d](https://github.com/maxgfr/ultraeval/commit/bb6db5d335ded96ca64f03c0ea76122ed3a766c1))

## [1.33.27](https://github.com/maxgfr/ultraeval/compare/v1.33.26...v1.33.27) (2026-12-22)


### Bug Fixes

* a crashed judge, an unfilled verdict or a missing record no longer reads as a pass ([4f1b1ce](https://github.com/maxgfr/ultraeval/commit/4f1b1ce01f72670f7654d39475ed00443674944d))
* backlogs name a test command that can run, and compare tells re-evaluation from change ([9d6d17c](https://github.com/maxgfr/ultraeval/commit/9d6d17cdc9410722e5b1c8b27edec570bc8791fc))
* **check:** say how to grade a finding that lies beyond the verification cap ([3e773cf](https://github.com/maxgfr/ultraeval/commit/3e773cfdef9f71c20fa116e9f578db32f44817b1))
* **skill:** shorten SKILL.md and its references ([2d54ebe](https://github.com/maxgfr/ultraeval/commit/2d54ebefd283a9367ee3536ca88fee08625795d9))

## [1.33.26](https://github.com/maxgfr/ultraeval/compare/v1.33.25...v1.33.26) (2026-12-21)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([0d6d97c](https://github.com/maxgfr/ultraeval/commit/0d6d97c5b4b19d24bc3d2e9a2fba217122465e95))

## [1.33.25](https://github.com/maxgfr/ultraeval/compare/v1.33.24...v1.33.25) (2026-12-15)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([f4ccb90](https://github.com/maxgfr/ultraeval/commit/f4ccb901c7df63a74d7ae12224c2b69033edd878))

## [1.33.24](https://github.com/maxgfr/ultraeval/compare/v1.33.23...v1.33.24) (2026-12-11)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([d9a7918](https://github.com/maxgfr/ultraeval/commit/d9a791842aced93996bc49598700b2378aa790b7))

## [1.33.23](https://github.com/maxgfr/ultraeval/compare/v1.33.22...v1.33.23) (2026-12-09)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([bd2f611](https://github.com/maxgfr/ultraeval/commit/bd2f61142ba4f93206f38b290909322534f37183))

## [1.33.22](https://github.com/maxgfr/ultraeval/compare/v1.33.21...v1.33.22) (2026-12-07)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([5dfe7f5](https://github.com/maxgfr/ultraeval/commit/5dfe7f5b9c99b6d917a6f7156d78f5d1328744d3))

## [1.33.21](https://github.com/maxgfr/ultraeval/compare/v1.33.20...v1.33.21) (2026-12-04)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([83e9ec9](https://github.com/maxgfr/ultraeval/commit/83e9ec9ecf99c18eec802fbd58c18c240f48e7d5))

## [1.33.20](https://github.com/maxgfr/ultraeval/compare/v1.33.19...v1.33.20) (2026-12-03)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([482d28a](https://github.com/maxgfr/ultraeval/commit/482d28a9602a5dc814480f2a9f0d63fac140f320))

## [1.33.19](https://github.com/maxgfr/ultraeval/compare/v1.33.18...v1.33.19) (2026-12-02)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([839ac00](https://github.com/maxgfr/ultraeval/commit/839ac001ce3198d2f8cb31d8a41aa7ecf9a68bde))

## [1.33.18](https://github.com/maxgfr/ultraeval/compare/v1.33.17...v1.33.18) (2026-11-30)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([44889b5](https://github.com/maxgfr/ultraeval/commit/44889b5abb25a624b612d65fee12ddf336941516))

## [1.33.17](https://github.com/maxgfr/ultraeval/compare/v1.33.16...v1.33.17) (2026-11-27)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([a5cbdcb](https://github.com/maxgfr/ultraeval/commit/a5cbdcbbac5ad073a59e1fb82a28463bf39c7f8c))

## [1.33.16](https://github.com/maxgfr/ultraeval/compare/v1.33.15...v1.33.16) (2026-11-27)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([eeb30b8](https://github.com/maxgfr/ultraeval/commit/eeb30b8055248e6ca69d56831f04ff370fd9537f))

## [1.33.15](https://github.com/maxgfr/ultraeval/compare/v1.33.14...v1.33.15) (2026-11-20)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([46651ae](https://github.com/maxgfr/ultraeval/commit/46651ae1d6cae9129e3a840e18a4f4acc22a8c93))

## [1.33.14](https://github.com/maxgfr/ultraeval/compare/v1.33.13...v1.33.14) (2026-11-19)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([3cd5e91](https://github.com/maxgfr/ultraeval/commit/3cd5e9124e04b41fe5c2639e49bda517f6e5876b))

## [1.33.13](https://github.com/maxgfr/ultraeval/compare/v1.33.12...v1.33.13) (2026-11-16)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([3b9d8c9](https://github.com/maxgfr/ultraeval/commit/3b9d8c9bf8d0e15e2d50c80befcffd1db7b164a0))

## [1.33.12](https://github.com/maxgfr/ultraeval/compare/v1.33.11...v1.33.12) (2026-11-14)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([1fc8982](https://github.com/maxgfr/ultraeval/commit/1fc8982e59e963834335e90b5d0f72920ec700bc))

## [1.33.11](https://github.com/maxgfr/ultraeval/compare/v1.33.10...v1.33.11) (2026-11-13)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([e0f5507](https://github.com/maxgfr/ultraeval/commit/e0f5507fedcf96960f62cbba7dbf93e3199bea4f))

## [1.33.10](https://github.com/maxgfr/ultraeval/compare/v1.33.9...v1.33.10) (2026-11-12)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([2121ef6](https://github.com/maxgfr/ultraeval/commit/2121ef66838e9a41346db99a0a3970b36674703a))

## [1.33.9](https://github.com/maxgfr/ultraeval/compare/v1.33.8...v1.33.9) (2026-11-11)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([c1f3c18](https://github.com/maxgfr/ultraeval/commit/c1f3c18631ea353f67404c6d0f84c475936632fb))

## [1.33.8](https://github.com/maxgfr/ultraeval/compare/v1.33.7...v1.33.8) (2026-11-11)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([3f619e4](https://github.com/maxgfr/ultraeval/commit/3f619e44581d43f3242e2ddb66e2dabd90a4537d))

## [1.33.7](https://github.com/maxgfr/ultraeval/compare/v1.33.6...v1.33.7) (2026-11-09)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([d1ce622](https://github.com/maxgfr/ultraeval/commit/d1ce62238c863063c97be1a5b2da45658eae4c8c))

## [1.33.6](https://github.com/maxgfr/ultraeval/compare/v1.33.5...v1.33.6) (2026-11-08)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([ce2b5c3](https://github.com/maxgfr/ultraeval/commit/ce2b5c32ec8e13d72294112421105b0416bf8efb))

## [1.33.5](https://github.com/maxgfr/ultraeval/compare/v1.33.4...v1.33.5) (2026-10-31)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([953c5f4](https://github.com/maxgfr/ultraeval/commit/953c5f4e803fd6edd42d2a5c2ea3ab234e0d8c57))

## [1.33.4](https://github.com/maxgfr/ultraeval/compare/v1.33.3...v1.33.4) (2026-10-30)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([3a58f9d](https://github.com/maxgfr/ultraeval/commit/3a58f9d9caa5fc5d5c92a7ec06f82c3144cbe85c))

## [1.33.3](https://github.com/maxgfr/ultraeval/compare/v1.33.2...v1.33.3) (2026-10-27)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([4dacab9](https://github.com/maxgfr/ultraeval/commit/4dacab975bc783b2e90c21003cccb24da7bd9e35))

## [1.33.2](https://github.com/maxgfr/ultraeval/compare/v1.33.1...v1.33.2) (2026-10-25)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([26e7bd4](https://github.com/maxgfr/ultraeval/commit/26e7bd49ff1fdfba76c1781c7e6d0dcc179d9241))

## [1.33.1](https://github.com/maxgfr/ultraeval/compare/v1.33.0...v1.33.1) (2026-10-21)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([a76e401](https://github.com/maxgfr/ultraeval/commit/a76e40111d06f6ce149b82ebb96a8d00e01d8a1d))

# [1.33.0](https://github.com/maxgfr/ultraeval/compare/v1.32.4...v1.33.0) (2026-10-20)


### Features

* make the skill agent-neutral ([#23](https://github.com/maxgfr/ultraeval/issues/23)) ([4e2e129](https://github.com/maxgfr/ultraeval/commit/4e2e12959bd838d1e9c3260d6387fd6b800dc476))

## [1.32.4](https://github.com/maxgfr/ultraeval/compare/v1.32.3...v1.32.4) (2026-10-19)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([97bda2f](https://github.com/maxgfr/ultraeval/commit/97bda2fbbdf794cdbf557a8afe0fc79d08937009))

## [1.32.3](https://github.com/maxgfr/ultraeval/compare/v1.32.2...v1.32.3) (2026-10-13)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([b1b72b6](https://github.com/maxgfr/ultraeval/commit/b1b72b66a5dd5065ea897eb5cff3caa1dd7b90f2))

## [1.32.2](https://github.com/maxgfr/ultraeval/compare/v1.32.1...v1.32.2) (2026-10-12)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([0a67cd5](https://github.com/maxgfr/ultraeval/commit/0a67cd58c35204e275c0e5ac182de5bbd5c12859))

## [1.32.1](https://github.com/maxgfr/ultraeval/compare/v1.32.0...v1.32.1) (2026-10-09)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([7f08cdd](https://github.com/maxgfr/ultraeval/commit/7f08cdda350ba74987d2466b9da0c1af964fcd96))

# [1.32.0](https://github.com/maxgfr/ultraeval/compare/v1.31.11...v1.32.0) (2026-10-08)


### Features

* **skill:** let the agent invoke ultraeval on request ([74fd2c3](https://github.com/maxgfr/ultraeval/commit/74fd2c3f6fb8da05dd9572aaf5792986b7def0af))

## [1.31.11](https://github.com/maxgfr/ultraeval/compare/v1.31.10...v1.31.11) (2026-10-05)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([17d1f93](https://github.com/maxgfr/ultraeval/commit/17d1f93d0127a480665779bafbab5fcbe7d0fc6f))

## [1.31.10](https://github.com/maxgfr/ultraeval/compare/v1.31.9...v1.31.10) (2026-10-03)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([6e33f4d](https://github.com/maxgfr/ultraeval/commit/6e33f4df87ba4ac9574acef3784b6764149ebd89))

## [1.31.9](https://github.com/maxgfr/ultraeval/compare/v1.31.8...v1.31.9) (2026-10-02)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([d269c62](https://github.com/maxgfr/ultraeval/commit/d269c621759a2af949efb3dee3a8adf9cd244dec))

## [1.31.8](https://github.com/maxgfr/ultraeval/compare/v1.31.7...v1.31.8) (2026-10-01)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([503f397](https://github.com/maxgfr/ultraeval/commit/503f3978b5de2840cad0c0b0e9f0bf706d6cacb8))

## [1.31.7](https://github.com/maxgfr/ultraeval/compare/v1.31.6...v1.31.7) (2026-09-30)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([2dea891](https://github.com/maxgfr/ultraeval/commit/2dea891497ecff2f20669cc1c29d8a07adc0f6db))

## [1.31.6](https://github.com/maxgfr/ultraeval/compare/v1.31.5...v1.31.6) (2026-09-30)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([eba3854](https://github.com/maxgfr/ultraeval/commit/eba38549bd77608b7897f335e86aa95bffd4657e))

## [1.31.5](https://github.com/maxgfr/ultraeval/compare/v1.31.4...v1.31.5) (2026-09-28)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([9e98450](https://github.com/maxgfr/ultraeval/commit/9e98450fd98d43c7f79580cb5cc71e536c006fd5))

## [1.31.4](https://github.com/maxgfr/ultraeval/compare/v1.31.3...v1.31.4) (2026-09-14)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([9f3ea7c](https://github.com/maxgfr/ultraeval/commit/9f3ea7ca067e038b4250a245b752b9865b0b437e))

## [1.31.3](https://github.com/maxgfr/ultraeval/compare/v1.31.2...v1.31.3) (2026-09-13)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([da1ab96](https://github.com/maxgfr/ultraeval/commit/da1ab96e840bd0dbb41e42702491de7e743b7a88))

## [1.31.2](https://github.com/maxgfr/ultraeval/compare/v1.31.1...v1.31.2) (2026-09-10)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([d1e9095](https://github.com/maxgfr/ultraeval/commit/d1e9095f628feebff10bebda33a5a943e384f1af))

## [1.31.1](https://github.com/maxgfr/ultraeval/compare/v1.31.0...v1.31.1) (2026-09-09)


### Bug Fixes

* **skills:** preserve manual invocation across agent hosts ([adf59b6](https://github.com/maxgfr/ultraeval/commit/adf59b611e94c964e63822cfadb3c3018b3b4c96))

# [1.31.0](https://github.com/maxgfr/ultraeval/compare/v1.30.3...v1.31.0) (2026-09-09)


### Bug Fixes

* distinguish unsupported claims from implementation defects ([149116d](https://github.com/maxgfr/ultraeval/commit/149116d9f4310ea30211e6699cfebe17713dd7d4))
* freeze explicit network access for web research benchmarks ([d9dcf93](https://github.com/maxgfr/ultraeval/commit/d9dcf93ede6042b45af448391a3055066858014a))
* permit scoped Git metadata writes in build benchmarks ([96da376](https://github.com/maxgfr/ultraeval/commit/96da376bd38c992be7a16533006e969cc6c479b4))
* route bounded claim checks without manufacturing audit defects ([e381293](https://github.com/maxgfr/ultraeval/commit/e38129376323275adc82a2708a171b1367abf485))


### Features

* run reproducible host benchmarks with isolated skills and measured usage ([ab019c0](https://github.com/maxgfr/ultraeval/commit/ab019c02d2226b2a20845fbcce36590e66e08ff1))

## [1.30.3](https://github.com/maxgfr/ultraeval/compare/v1.30.2...v1.30.3) (2026-09-09)


### Bug Fixes

* **engine:** update shared engines and maintenance tool ([593804c](https://github.com/maxgfr/ultraeval/commit/593804c9c8fc79287a852de365570a292308f32e))

## [1.30.2](https://github.com/maxgfr/ultraeval/compare/v1.30.1...v1.30.2) (2026-09-08)


### Bug Fixes

* **engine:** separate workflow maintenance from automatic repins ([fcdbc5f](https://github.com/maxgfr/ultraeval/commit/fcdbc5f2d81d399297918885e73f940c16c82a7c))

## [1.30.1](https://github.com/maxgfr/ultraeval/compare/v1.30.0...v1.30.1) (2026-09-08)


### Bug Fixes

* **engine:** unify pins, repins and shared engine adapters ([aeb892a](https://github.com/maxgfr/ultraeval/commit/aeb892a128aa881e8edf84d059e0a3ee1b0393a8))
* **engine:** unify pins, repins and shared engine adapters ([6146718](https://github.com/maxgfr/ultraeval/commit/614671816662fd16bbff6b4262efe2cc727191bc))

# [1.30.0](https://github.com/maxgfr/ultraeval/compare/v1.29.0...v1.30.0) (2026-09-08)


### Features

* **engine:** re-pin vendored engines ([332f795](https://github.com/maxgfr/ultraeval/commit/332f795c79b2624a7cfc76eca02e6cdc204f767b))

# [1.29.0](https://github.com/maxgfr/ultraeval/compare/v1.28.0...v1.29.0) (2026-09-07)


### Features

* harden verification, add workflows and require explicit skill invocation ([0b7bea0](https://github.com/maxgfr/ultraeval/commit/0b7bea077927d4ba270053b5573a2411b413b77d))

# [1.28.0](https://github.com/maxgfr/ultraeval/compare/v1.27.0...v1.28.0) (2026-09-07)


### Features

* **engine:** re-pin vendored engines ([11a578c](https://github.com/maxgfr/ultraeval/commit/11a578c87ea71f211988a4edaf804fee2cb30cee))

# [1.27.0](https://github.com/maxgfr/ultraeval/compare/v1.26.0...v1.27.0) (2026-09-03)


### Features

* **engine:** re-pin vendored engines ([81f4f19](https://github.com/maxgfr/ultraeval/commit/81f4f190fff2fea7c4e80c01fd3d262bc92fb6d0))

# [1.26.0](https://github.com/maxgfr/ultraeval/compare/v1.25.0...v1.26.0) (2026-09-02)


### Features

* **engine:** re-pin vendored engines ([d98f857](https://github.com/maxgfr/ultraeval/commit/d98f857a284a8c1bcc11ed6246958374dce8648e))

# [1.25.0](https://github.com/maxgfr/ultraeval/compare/v1.24.1...v1.25.0) (2026-08-31)


### Features

* **engine:** re-pin vendored engines ([27c5e16](https://github.com/maxgfr/ultraeval/commit/27c5e16ed7279e00ff140a97b544638e4094cd4d))

## [1.24.1](https://github.com/maxgfr/ultraeval/compare/v1.24.0...v1.24.1) (2026-08-25)


### Bug Fixes

* make ultraeval compatible with Codex ([33fd5c1](https://github.com/maxgfr/ultraeval/commit/33fd5c1210eefffbd5715c8413e501a06da70762))

# [1.24.0](https://github.com/maxgfr/ultraeval/compare/v1.23.0...v1.24.0) (2026-08-13)


### Features

* **engine:** re-pin vendored engines ([7373a87](https://github.com/maxgfr/ultraeval/commit/7373a872ac34ec5ed34a635394ace0b81e0dde95))

# [1.23.0](https://github.com/maxgfr/ultraeval/compare/v1.22.0...v1.23.0) (2026-08-06)


### Features

* **engine:** re-pin codeindex v2.26.0 ([1cba0a3](https://github.com/maxgfr/ultraeval/commit/1cba0a3d99fbe9249fd75a949e7c957d79e06036))
* **engine:** re-pin codeindex v2.27.1 ([ccc1af2](https://github.com/maxgfr/ultraeval/commit/ccc1af2ee9c2fd371c8966dc366540484b5bdc7e))

# [1.22.0](https://github.com/maxgfr/ultraeval/compare/v1.21.0...v1.22.0) (2026-08-01)


### Features

* **engine:** re-pin codeindex v2.24.1 ([8250d3a](https://github.com/maxgfr/ultraeval/commit/8250d3ab9b3649bea03683653668aabda5cd119f))

# [1.21.0](https://github.com/maxgfr/ultraeval/compare/v1.20.0...v1.21.0) (2026-07-31)


### Features

* **engine:** re-pin codeindex v2.22.0 ([2548fad](https://github.com/maxgfr/ultraeval/commit/2548fadc988b51a605b04eeafff28d67d689afa2))

# [1.20.0](https://github.com/maxgfr/ultraeval/compare/v1.19.0...v1.20.0) (2026-07-29)


### Features

* **mcp:** serve ultraeval over the Model Context Protocol ([6af7a5f](https://github.com/maxgfr/ultraeval/commit/6af7a5fcd13f5ebb84e39b5d7dcaff008e1cdfb5))

# [1.19.0](https://github.com/maxgfr/ultraeval/compare/v1.18.0...v1.19.0) (2026-07-26)


### Features

* **engine:** re-pin codeindex v2.20.1 ([9a61d59](https://github.com/maxgfr/ultraeval/commit/9a61d59185b515ea2f2bd459d8d452e862a42a57))

# [1.18.0](https://github.com/maxgfr/ultraeval/compare/v1.17.0...v1.18.0) (2026-07-25)


### Features

* **skill:** drop the unvalidated discipline apparatus, add the rule the tests earned ([8ad679a](https://github.com/maxgfr/ultraeval/commit/8ad679a2715bdb26cf0db615ff984fe160aa4dd3))

# [1.17.0](https://github.com/maxgfr/ultraeval/compare/v1.16.0...v1.17.0) (2026-07-25)


### Bug Fixes

* **cli:** a bad flag value can no longer disarm a gate in silence ([270709d](https://github.com/maxgfr/ultraeval/commit/270709daf1a60986b2cbc44d6a0dbf7275eb52fa))
* close the gaps the first pass documented instead of fixing ([eba66ec](https://github.com/maxgfr/ultraeval/commit/eba66ec02865755521c3064d01aeacc6c50ffacb))
* **docs:** reconcile the skill docs with what the engine actually does ([dd93d1a](https://github.com/maxgfr/ultraeval/commit/dd93d1ad5c2346402f6f0edae24a2c3b5d2227a4))


### Features

* **skill:** turn ultraeval into a reference, not just a procedure ([00ce5bc](https://github.com/maxgfr/ultraeval/commit/00ce5bcd7d0f033af7515174e4ad5979289fea15))

# [1.16.0](https://github.com/maxgfr/ultraeval/compare/v1.15.0...v1.16.0) (2026-07-24)


### Features

* **engine:** re-pin codeindex v2.16.0 ([2aade1e](https://github.com/maxgfr/ultraeval/commit/2aade1e24790873363d5a2b3d07c4d3d3c20cb73))

# [1.15.0](https://github.com/maxgfr/ultraeval/compare/v1.14.0...v1.15.0) (2026-07-24)


### Features

* **engine:** re-pin codeindex v2.15.0 ([bdcb7de](https://github.com/maxgfr/ultraeval/commit/bdcb7de31cbddf49f665b0fc6cbb159e2840609e))

# [1.14.0](https://github.com/maxgfr/ultraeval/compare/v1.13.0...v1.14.0) (2026-07-24)


### Features

* **engine:** re-pin codeindex v2.14.0 ([7edd4d5](https://github.com/maxgfr/ultraeval/commit/7edd4d52fbd27ebfa775a8142cd3681ce32b2b61))

# [1.13.0](https://github.com/maxgfr/ultraeval/compare/v1.12.1...v1.13.0) (2026-07-24)


### Features

* **engine:** re-pin codeindex v2.13.0 ([5739031](https://github.com/maxgfr/ultraeval/commit/5739031e14717929f17e91b84fd11999756face2))

## [1.12.1](https://github.com/maxgfr/ultraeval/compare/v1.12.0...v1.12.1) (2026-07-23)


### Bug Fixes

* **engine:** ship the codeindex v2.12.0 re-pin in a release ([1c5e980](https://github.com/maxgfr/ultraeval/commit/1c5e980fd2200d3cdf612c6852fdbc63142e0254)), closes [#9](https://github.com/maxgfr/ultraeval/issues/9)

# [1.12.0](https://github.com/maxgfr/ultraeval/compare/v1.11.0...v1.12.0) (2026-07-23)


### Features

* **engine:** re-pin the codeindex engine at v2.10.0 ([210d161](https://github.com/maxgfr/ultraeval/commit/210d16193ee41ab8c52038561d0225db2773c2f9))

# [1.11.0](https://github.com/maxgfr/ultraeval/compare/v1.10.0...v1.11.0) (2026-07-22)


### Features

* **analyze:** adopt the vendored codeindex engine ([03ff135](https://github.com/maxgfr/ultraeval/commit/03ff1354aa22f4a06e7b50a90667cb9a48107dfe))

# [1.10.0](https://github.com/maxgfr/ultraeval/compare/v1.9.0...v1.10.0) (2026-07-22)


### Features

* **eval:** métier-only evals, run-dir auto-gitignore, one-shot evals ([a702100](https://github.com/maxgfr/ultraeval/commit/a7021008895ae2d86a2da54941ceae4a2c78e4d1))

# [1.9.0](https://github.com/maxgfr/ultraeval/compare/v1.8.1...v1.9.0) (2026-07-12)


### Bug Fixes

* **verify:** fail fast on a wrong-shaped --apply verdicts file ([d725a2e](https://github.com/maxgfr/ultraeval/commit/d725a2ea2c4107dd2d24cda74c608ec1101f419a))


### Features

* **plan:** cross-run judge calibration anchor in the emitted judge contract ([e8ef5c9](https://github.com/maxgfr/ultraeval/commit/e8ef5c928c3390c4ca0f94899c29720dfacef528))

## [1.8.1](https://github.com/maxgfr/ultraeval/compare/v1.8.0...v1.8.1) (2026-07-10)


### Bug Fixes

* **check:** --semantic warns when the verdict layer was never applied ([aae9faf](https://github.com/maxgfr/ultraeval/commit/aae9fafcb5555b575fd1671cd261f7038e0fce16))
* **check:** enforce pair-level adjudication coverage in the require-verify gate ([62c0118](https://github.com/maxgfr/ultraeval/commit/62c011812f51ae94a04a9c855eba654ca3a6d58f))
* **check:** re-reduce verdicts[] against live findings so the semantic gate fails closed ([99261d4](https://github.com/maxgfr/ultraeval/commit/99261d455622348f42d4e7de6b089f4abaf4de14))

# [1.8.0](https://github.com/maxgfr/ultraeval/compare/v1.7.1...v1.8.0) (2026-07-09)


### Bug Fixes

* **analyze:** credit test coverage via the import graph, not just base name (FIX-007) ([56e93aa](https://github.com/maxgfr/ultraeval/commit/56e93aa4f83364a0a4a2f1d61fd1f0f311e85cba))
* **backlog:** detect runner from resolved targetAbs on moved runs (FIX-003) ([dd9d614](https://github.com/maxgfr/ultraeval/commit/dd9d6144064a70d6b350603c21e021b3cee61a7b))
* **backlog:** guessTestFile follows the target repo's real test layout (FIX-020) ([fb92e0f](https://github.com/maxgfr/ultraeval/commit/fb92e0fb922fcfaee10190ef94e80a96bdf4a187))
* **backlog:** skill verify.command uses the detected runner, not a hardcoded pnpm string (FIX-016) ([e4c265a](https://github.com/maxgfr/ultraeval/commit/e4c265a710a7c5b15484642e00c17e8d86460df6))
* **check:** classify a malformed core artifact as a usage error (exit 2) (FIX-013) ([36ba321](https://github.com/maxgfr/ultraeval/commit/36ba321b3d1c2cf5f00feef0c98e3ed7e3a1a2f6))
* **clean:** preserve remediation deliverables unless --all (FIX-001) ([0f9e52a](https://github.com/maxgfr/ultraeval/commit/0f9e52a036c4fa0ec7dffc788d277adf98f78930))
* **cli:** bare no-command invocation exits 2 with help on stderr (FIX-012) ([112b239](https://github.com/maxgfr/ultraeval/commit/112b239c92f7acd39aa5f172179de1630bef899f))
* **compare:** fail --gate on a P0 severity escalation across a retitle (FIX-011) ([124e9e2](https://github.com/maxgfr/ultraeval/commit/124e9e223dd2d04bc13a91f3ecd246d1bc7e83bd))
* **fix,rejudge:** parse-safe guard on generated workflows (FIX-002) ([6e28ce3](https://github.com/maxgfr/ultraeval/commit/6e28ce3c3021e4e9af653922a3e7c51e07e9ede4))
* **fix:** echo the exact verify command + cwd before verify-fix replays it (FIX-010) ([479ef94](https://github.com/maxgfr/ultraeval/commit/479ef947de5b1679c5d6c50e55054c81e40eaa48))
* **score:** anchor the --history default ledger to the target repo, not the cwd (FIX-015) ([fbc4b01](https://github.com/maxgfr/ultraeval/commit/fbc4b01bb370354898c66e95d2e062431e1efae8))
* **score:** report agreement as NA for a single-judge panel (FIX-005) ([6cd9692](https://github.com/maxgfr/ultraeval/commit/6cd96920384011e8666dfd908f5ec984fff0f177))
* **templates:** generated workflow exits 2 with guidance under plain node (FIX-025) ([1753c05](https://github.com/maxgfr/ultraeval/commit/1753c05848448a3db2aca3deb272f704dd1ab11c))
* **util:** make writeText atomic (temp file + rename) so a crash cannot truncate output ([cd87188](https://github.com/maxgfr/ultraeval/commit/cd87188f199fa00dc7d79e939984cee7d2c74f87))
* **util:** readJson names the offending file on a parse error (FIX-014) ([3f57465](https://github.com/maxgfr/ultraeval/commit/3f5746542dd48b312971c9ed49a99552d2b1ad74))
* **verify,cli:** report the actually-planted honeypot count, not the requested one (FIX-008) ([2500807](https://github.com/maxgfr/ultraeval/commit/25008077eff115f947d3a1465f6d6e9fd7be2292))


### Features

* **check:** --strict-scope hard-fails out-of-scope findings on a diff run (FIX-009) ([d2939f4](https://github.com/maxgfr/ultraeval/commit/d2939f485b99b45d9ed4313e19baeae0978d445b))
* **check:** re-validate provenance dimensionsHash and warn on post-init rubric drift (FIX-009) ([bbdd1e1](https://github.com/maxgfr/ultraeval/commit/bbdd1e116ee269e71b8ba3919737fd6410632328))
* **cli:** check --json emits the machine-readable CheckResult for CI (FIX-017) ([3cb2fe7](https://github.com/maxgfr/ultraeval/commit/3cb2fe75f0c5d10cebaf74e58d0fc209a1f6762e))
* **cli:** read-only `history` subcommand renders the score-trend ledger (FIX-022) ([73f2417](https://github.com/maxgfr/ultraeval/commit/73f24175575062547ea1b4111fb5490f057e406f))


### Performance Improvements

* **backlog:** detect test convention + runner once, not per finding (FIX-004) ([cfa0d32](https://github.com/maxgfr/ultraeval/commit/cfa0d32ecdf0434f9cdccfd4713a204720e31682))
* **sarif:** thread a run-scoped lineCache through buildSarif (FIX-008) ([022eec0](https://github.com/maxgfr/ultraeval/commit/022eec06b89043336773eabae987098bc9be2eeb))
* **util:** memoize per-invocation file reads in resolveEvidence/extractContext (FIX-024) ([1a4a87b](https://github.com/maxgfr/ultraeval/commit/1a4a87b7ec3bccad66e6e4783046992cf6626e42))

## [1.7.1](https://github.com/maxgfr/ultraeval/compare/v1.7.0...v1.7.1) (2026-07-09)


### Bug Fixes

* **plan:** remove the counterpart artifact when switching workflow<->eco + improve-mode runbook test ([#7](https://github.com/maxgfr/ultraeval/issues/7)) ([3704b79](https://github.com/maxgfr/ultraeval/commit/3704b79810ba18beef31789e3949f0a591ee2bda))

# [1.7.0](https://github.com/maxgfr/ultraeval/compare/v1.6.0...v1.7.0) (2026-07-09)


### Features

* **plan:** orchestrate alias + --eco sequential runbook (family alignment) ([#6](https://github.com/maxgfr/ultraeval/issues/6)) ([55780ff](https://github.com/maxgfr/ultraeval/commit/55780ffd3e857d2e539d8db2c8c0c3e5b702e295))

# [1.6.0](https://github.com/maxgfr/ultraeval/compare/v1.5.0...v1.6.0) (2026-07-09)


### Features

* **cli,eval:** status command, unknown-flag rejection, judge independence, diff-scoped runs, SKILL.md v2 procedure ([04107a1](https://github.com/maxgfr/ultraeval/commit/04107a1356dab4ecdcc6e4fadcbfa5921319a531))

# [1.5.0](https://github.com/maxgfr/ultraeval/compare/v1.4.0...v1.5.0) (2026-07-09)


### Bug Fixes

* **gate,backlog,score:** close the RUN-3 P1/P2 findings the self-eval surfaced ([5f251e4](https://github.com/maxgfr/ultraeval/commit/5f251e449938fe05ea121d8670afdf8a3afba6de))
* **polish:** sharded verify message, clean eval.sarif, rank folds as open, actionable backlog error ([57bea3d](https://github.com/maxgfr/ultraeval/commit/57bea3d70624152ac8cf7aeb2224c41644f69e47))


### Features

* **execute:** normed live-scenario library and budget-aware generated workflow ([2a6ce2a](https://github.com/maxgfr/ultraeval/commit/2a6ce2ae6d468cfb8448943135d0c8f6e6e487d0))
* **fix:** close the red-green loop — dispatchable fix-agent contracts and verify-fix ([f4040cd](https://github.com/maxgfr/ultraeval/commit/f4040cdd91755ce6814f2ab55fcec9d944ec0892))
* **gate:** honeypot skeptic-checks and judge calibration (protocol v2) ([5dcd204](https://github.com/maxgfr/ultraeval/commit/5dcd20475cff06b6b9aad2a1503ec2833eb2b7eb))
* **rejudge:** test-retest verdict stability from reused artifacts ([397f7f9](https://github.com/maxgfr/ultraeval/commit/397f7f9aa9312d74852e1af3d3001f9768d68663))
* **score,backlog:** history ledger, weight-sensitivity, derived dependsOn ([d875306](https://github.com/maxgfr/ultraeval/commit/d8753060bd0864955adc2366796430ff276f158c))

# [1.4.0](https://github.com/maxgfr/ultraeval/compare/v1.3.0...v1.4.0) (2026-07-09)


### Bug Fixes

* **contracts:** executor safety notes, verdicts-file shape doc, impact mapping doc, CLI pinning, Node 18 full-surface CI ([6a15e88](https://github.com/maxgfr/ultraeval/commit/6a15e8887d85de49630f9ef04c8b0e5bc5669800))
* **gate:** close the evidence-laundering and partial-adjudication bypasses; guard clean --all ([b7f77a9](https://github.com/maxgfr/ultraeval/commit/b7f77a943adf808ba19875b3e4b5912d3a531d17))


### Features

* **engine:** precise test matching, validated rank, calibrated bar, judge agreement, shared helpers ([bfb460e](https://github.com/maxgfr/ultraeval/commit/bfb460ea8a93bb3c26b7159d429a4ec7761a6c8a))
* **interop:** evidence-fingerprint compare with --gate/--json, real JSON Schema, SARIF export ([a1ca3e1](https://github.com/maxgfr/ultraeval/commit/a1ca3e1d1c0e35d14e126855687378af5c782fa1))
* **protocol:** record run provenance, stamp scorecards, and gate run comparability ([4e05dff](https://github.com/maxgfr/ultraeval/commit/4e05dff8cb24bc28754956994cb82d31fd27cb8b))
* **rubrics:** codify SEVERITY_DEFS and anchor every starter dimension to an external referential ([9d50229](https://github.com/maxgfr/ultraeval/commit/9d502295380d1c36729863209ace14ac2903fb99))

# [1.3.0](https://github.com/maxgfr/ultraeval/compare/v1.2.0...v1.3.0) (2026-07-08)


### Features

* implement the 6 self-found opportunities (analyze --since/--json, compare, exclude generated bundles, --rank --check) ([60e5f35](https://github.com/maxgfr/ultraeval/commit/60e5f35e124adeece42335817c8620a0d16ae50f))

# [1.2.0](https://github.com/maxgfr/ultraeval/compare/v1.1.1...v1.2.0) (2026-07-08)


### Features

* analysis engine (analyze/brainstorm) + grounded opportunities + eval modes ([8ea1e7d](https://github.com/maxgfr/ultraeval/commit/8ea1e7d2050d1156d5e897d7a9aae754de24c281))

## [1.1.1](https://github.com/maxgfr/ultraeval/compare/v1.1.0...v1.1.1) (2026-07-08)


### Bug Fixes

* `--version`/`-v` print the version, not help ([ab15da5](https://github.com/maxgfr/ultraeval/commit/ab15da576925db6811e94b565275d2832ba5f2e3))

# [1.1.0](https://github.com/maxgfr/ultraeval/compare/v1.0.0...v1.1.0) (2026-07-08)


### Features

* scored verdict, category-aware rubrics, findings-schema gate, and check warnings ([abec8b0](https://github.com/maxgfr/ultraeval/commit/abec8b083746a02fa837c1f54ec69d9c719e2f77))

# 1.0.0 (2026-07-07)


### Features

* ultraeval — evaluate a skill or codebase into a grounded TDD fix backlog ([902505a](https://github.com/maxgfr/ultraeval/commit/902505a3b54a5eb750e72376d4be27c40f116d7a))
