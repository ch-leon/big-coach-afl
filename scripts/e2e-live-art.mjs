// Real engine → live renderer checks. Artifacts stay outside source control.
// E2E_URL=http://localhost:5173 CHROMIUM_PATH=/usr/bin/chromium node scripts/e2e-live-art.mjs
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { webkit } from 'playwright-core-webkit';
import { closeWeekSummary, holdDate, waitForClubForm } from './e2e-webkit/common.mjs';
const out = process.env.E2E_OUT ?? 'e2e-output/live-art';
await mkdir(out, {recursive:true});
const browser = process.env.E2E_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({executablePath:process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium', args:['--no-sandbox']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${process.env.E2E_URL ?? 'http://localhost:5173/'}#lab?seed=1`);
  await page.waitForFunction(()=>window.__lab?.game.scene.getScene('Lab')?.view);
  await page.locator('.nrl-lab-collapse').click();
  // Find actual engine events; no authored contact cases or forced outcomes.
  const moments=await page.evaluate(()=>{
    const r=window.__lab.ctrl.runner; const found={};
    r.onEvents=null;
    while(r.tick<10000 && !r.finished) {
      r.step(); const s=r.cur, c=s.contact;
      const holder=s.players.find(p=>p.side===s.ball.holder?.side && p.slot===s.ball.holder?.slot);
      if(holder && holder.caughtTick===s.tick && ['run','idle'].includes(holder.pose)) found.catch ??= s.tick;
      if(holder?.pose==='dummyHalf') found.pickup ??= s.tick;
      if(s.players.some(p=>p.pose==='pass')) found.pass ??= s.tick;
      if(c) {
        if(c.defenders.length>=2 && !c.outcome && s.tick>=Math.max(...c.joinedTicks)+3) found.group ??= s.tick;
        if(c.defenders.length===3 && s.tick>=Math.max(...c.joinedTicks)+3) found.three ??= s.tick;
        if(c.outcome) found[c.outcome] ??= s.tick;
        if(c.releaseTick>s.tick+4 && s.tick>c.resolvedTick+3) found.ground ??= s.tick;
        if(s.players.some(p=>p.side===c.carrier.side && p.slot===c.carrier.slot && p.pose==='ptb')) found.ptb ??= s.tick;
      }
      if(!s.ball.holder) found.flight ??= s.tick;
      if(['group','three','tackle','big-hit','break-tackle','strip','ground','ptb','flight','catch','pickup','pass'].every(k=>found[k]!==undefined)) break;
    }
    return found;
  });
  console.log('Actual moments',moments);
  for(const required of ['group','tackle','ground','ptb','flight','catch','pickup','pass']) assert.ok(moments[required]!==undefined,required);
  const inspect=()=>page.evaluate(()=>{
    const {ctrl,game}=window.__lab, s=game.scene.getScene('Lab'), r=ctrl.runner;
    const state=s.view.contactState;
    return {tick:r.tick, contact:state?.kind, visible:s.contact.sprite.visible,
      hidden:Object.values(s.players).flat().filter(a=>!a.sprite.visible).map(a=>a.who).sort(),
      expected:state?[state.contact.carrier,...state.contact.defenders].map(p=>p.who).sort():[],
      ball:s.ball.sprite.visible, held:!!r.cur.ball.holder,
      textures:game.textures.getTextureKeys().length,cache:s.playerFrames.size,
      actors:Object.values(s.players).flat().map(a=>[a.who,a.sprite.texture.getSourceImage().toDataURL()]),
      player:s.players.home[0].sprite.texture.getSourceImage().toDataURL(),
      group:s.contact.sprite.texture.getSourceImage().toDataURL()};
  });
  const seek=async tick=>{
    await page.evaluate(t=>{const {ctrl,game}=window.__lab;ctrl.seek(t);const s=game.scene.getScene('Lab');s.view.draw(ctrl.runner.cur,ctrl.runner.cur,1);s.cameras.main.centerOn(s.ball.gx,s.ball.gy);},tick);
    await page.waitForTimeout(200);
  };
  for(const [name,tick] of Object.entries(moments)) {
    await seek(tick+(name==='strip'||name==='break-tackle'?2:0));
    const state=await inspect();
    assert.equal(state.ball,!state.held,`${name}: only flying ball uses separate sprite`);
    if(state.visible) assert.deepEqual(state.hidden,state.expected,`${name}: exact contact participants`);
    else assert.equal(state.hidden.length,0,`${name}: ordinary actors restored`);
    assert.ok(state.cache<=768);
    await page.screenshot({path:`${out}/${name}.png`});
  }
  await seek(moments.group);
  const first=await inspect();
  await page.waitForTimeout(500);
  const paused=await inspect();
  assert.equal(first.player,paused.player);assert.equal(first.group,paused.group);
  await seek(moments.group+50);await seek(moments.group);
  const replay=await inspect();
  assert.equal(first.player,replay.player);assert.equal(first.group,replay.group);
  assert.equal(first.textures,replay.textures,'seek does not allocate textures');
  for(const name of ['catch','ptb','pickup','pass']) {
    await seek(moments[name]+1); const original=await inspect();
    await page.waitForTimeout(100); assert.deepEqual((await inspect()).actors,original.actors,`${name}: pause freezes handling`);
    await seek(moments[name]+40); await seek(moments[name]+1);
    const repeated=await inspect();
    assert.deepEqual(repeated.actors,original.actors,`${name}: seek reproduces every player`);
    assert.equal(repeated.ball,!repeated.held,`${name}: ownership controls the only ball`);
  }
  await page.setViewportSize({width:844,height:390});
  await seek(moments.group);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:`${out}/mobile.png`});
  await page.setViewportSize({width:1280,height:800});
  if(process.env.E2E_RECORD==='1') {
    await seek(Math.max(0,moments.group-45));
    await page.evaluate(()=>{
      const canvas=window.__lab.game.canvas, chunks=[];
      const rec=new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm'});
      rec.ondataavailable=e=>chunks.push(e.data);
      window.__liveArtRecording=new Promise(resolve=>rec.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(chunks,{type:'video/webm'}).arrayBuffer()))));
      window.__liveArtRecorder=rec;rec.start();window.__lab.ctrl.setSpeed(1);window.__lab.ctrl.play();
    });
    await page.waitForTimeout(22000);
    await page.evaluate(()=>{window.__lab.ctrl.pause();window.__liveArtRecorder.stop();});
    await writeFile(`${out}/live-match.webm`,Buffer.from(await page.evaluate(()=>window.__liveArtRecording)));
  }
  // Restart the same Phaser scene: old dynamic textures must be released.
  await page.evaluate(()=>{const {game,ctrl}=window.__lab;ctrl.pause();const s=game.scene.getScene('Lab');s.scene.restart(s.sys.settings.data);});
  await page.waitForTimeout(1200);
  const restarted=await inspect();
  assert.equal(restarted.textures,first.textures,'scene restart frees previous fixture textures');

  await page.close();

  // Career uses LivePlayback, while the lab above drives LiveView directly.
  const career=await browser.newPage({viewport:{width:844,height:390}});
  career.on('pageerror',e=>errors.push(e.message));
  // A fresh career can start on our kick. Select the usual middle restart.
  await holdDate(career,1797154911325); // Same draw as e2e-league-art.
  await career.addInitScript(closeWeekSummary);
  await career.addInitScript(()=>localStorage.setItem('aussie-sim.iosInstallHintShown','1'));
  await career.goto(`${process.env.E2E_URL ?? 'http://localhost:5173/'}?e2e`);
  await waitForClubForm(career);
  await career.locator('[data-nrl-start]').click();
  await career.locator('[data-nrl-league-selection]').waitFor({ timeout: 60000 });
  await career.locator('[data-nrl-league-confirm]').click();
  await career.locator('[data-nrl-league-selection]').waitFor({ state: 'detached', timeout: 60000 });
  await career.locator('[data-expansion-work]').click();
  await career.locator('.nrl-dock [data-hud="advance"]').click();
  for(let i=0;i<2;i++) {
    const ask=career.locator('[data-confirm-advance], [data-ask-proceed]');
    if(await ask.count()) await ask.first().click();
  }
  await career.locator('.nrl-mo-controls').waitFor({timeout:30000});
  await career.evaluate(()=>document.querySelector('[data-intro-skip]')?.click());
  // One speed button (SuperCOOKED 40): click until it reads ×1.
  for (let i = 0; i < 4 && (await career.locator('.nrl-mo-speed').getAttribute('data-speed')) !== '1'; i++) await career.locator('.nrl-mo-speed').click();
  // Take the sample on the same frame as the hold. On a bust the falling
  // tackler already has a separate sprite and only the carrier stays hidden.
  const actual=await (await career.waitForFunction(()=>{
    const s=window.__nrlGame?.scene.getScene('Match'), state=s?.playback?.view?.contactState;
    if(!state || state.phase==='ptb' || state.kind==='break' || !state.joined.length || !s.playback.runner.cur.ball.holder) return false;
    s.playback.runner.pause();
    const actors=Object.entries(s.players).flatMap(([side,team])=>team.map((a,slot)=>({id:side+'-'+slot,sprite:a.sprite})));
    return {players:actors.filter(a=>a.sprite.visible).map(a=>a.sprite.texture.key),pair:s.contact.sprite.texture.key,
      hidden:actors.filter(a=>!a.sprite.visible).map(a=>a.id).sort(),
      expected:[state.contact.carrier,...state.joined.map(j=>j.player)].map(p=>p.side+'-'+p.slot).sort(),
      contact:s.contact.sprite.visible,ball:s.ball.sprite.visible};
  },null,{timeout:60000})).jsonValue();
  assert.equal(actual.contact,true);assert.deepEqual(actual.hidden,actual.expected);assert.equal(actual.ball,false);
  // The default career uses a shared chibi canvas. Hidden participants can
  // retain their previous texture while the pair is on screen.
  assert.match(actual.pair, /^lab-chibi-pair~/);
  assert.ok(actual.players.length > 0);
  assert.ok(actual.players.every(k=>/^lab-chibi-(home|away|miss)-\d+~/.test(k)),actual.players.join(', '));
  await career.screenshot({path:`${out}/career-mobile.png`});
  await checkCallReport(career);
  await career.close();
  assert.deepEqual(errors,[]);
  await writeFile(`${out}/report.json`,JSON.stringify({moments,errors,textureCount:first.textures,paused:true,replayed:true,mobile:true,restarted:true,career:true,callReport:true},null,2));
  console.log('PASS: actual contact participants/outcomes, one ball, pause, replay, phone, bounded cache/textures, scene restart, career match and call report.');
} finally {await browser.close();}

// Use the watched team's real calls and Skip. Check the report with Larger text
// and landscape safe areas, where the round could reach into possession.
async function checkCallReport(page) {
  await page.evaluate(() => {
    const p = window.__nrlGame.scene.getScene('Match').playback;
    const side = p.opts.coachSide;
    let calls = 0;
    for (let i = 0; i < 4200 && !p.sim.finished; i++) {
      if (p.scrumDecision) p.leaveScrumToHalfback();
      if (p.restartKickPrompt) p.chooseRestartKick('kickoff-long', 'middle');
      const attack = ['hit-up', 'shift-left', 'shift-right'][calls % 3];
      for (const call of [attack, 'rush', 'hold']) {
        if (!p.callRefusal(side, call) && !p.call(side, call)) { calls++; break; }
      }
      p.runner.step();
    }
    p.skip();
  });
  await page.locator('.nrl-mo-ft [data-report]').click({timeout: 60000});
  await page.locator('[data-call-result]').first().waitFor();
  await page.setViewportSize({width: 667, height: 320});
  await page.evaluate(() => {
    const root = document.documentElement;
    root.dataset.textSize = 'larger';
    root.style.setProperty('--nrl-text-scale', '1.3');
    for (const [side, pad] of Object.entries({l: 28, r: 28, b: 12})) root.style.setProperty('--nrl-safe-' + side, pad + 'px');
  });
  const problems = await page.evaluate(async () => {
    await document.fonts.ready;
    const failed = [];
    const box = s => document.querySelector(s).getBoundingClientRect();
    const scroll = box('.nrl-rp-scroll');
    if (box('.nrl-rp-head .nrl-rp-tag').right > scroll.right + 1) failed.push('result overlaps stats');
    const scores = document.querySelectorAll('.nrl-report .nrl-rp-pts');
    if (scores.length !== 2) failed.push('missing score');
    for (const item of document.querySelectorAll('.nrl-report [data-call-result], .nrl-report .nrl-rp-pts')) {
      item.scrollIntoView({block: 'center', behavior: 'instant'});
      await new Promise(resolve => requestAnimationFrame(resolve));
      const b = item.getBoundingClientRect();
      if (b.top < scroll.top - 1 || b.bottom > scroll.bottom + 1 || b.left < scroll.left - 1 ||
          b.right > scroll.right + 1 || item.scrollWidth > item.clientWidth + 1) failed.push(item.innerText);
    }
    document.querySelector('.nrl-rp-scroll').scrollTop = 0;
    return failed;
  });
  await page.screenshot({path: `${out}/career-calls.png`});
  assert.deepEqual(problems, []);
  await page.locator('.nrl-rp-back').click();
  await page.locator('.nrl-report').waitFor({ state: 'detached' });
}
