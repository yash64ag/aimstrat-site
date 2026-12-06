module.exports=[23322,e=>{"use strict";async function s(){let{isProduction:s,productionProblems:t}=await e.A(44565);if(s){let e=t();if(e.length&&"1"!==process.env.ALLOW_DEV_SETTINGS_IN_PRODUCTION)throw Error(`AimStrat won't start with development settings:
- ${e.join("\n- ")}
See docs/DEPLOY.md.`);return}let{getDb:r}=await e.A(5968);await r()}e.s(["register",0,s])},44565,e=>{e.v(s=>Promise.all(["server/chunks/src_lib_config_ts_046tg8wb6vwch._.js"].map(s=>e.l(s))).then(()=>s(24820)))},5968,e=>{e.v(s=>Promise.all(["server/chunks/[externals]__0295b6kshzatk._.js","server/chunks/src_lib_config_ts_046tg8wb6vwch._.js","server/chunks/_0yj5p32z54w31._.js"].map(s=>e.l(s))).then(()=>s(65438)))}];

//# sourceMappingURL=src_0hpvvxi-fwnu1._.js.map