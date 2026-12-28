import json, subprocess, sys
from playwright.sync_api import sync_playwright
def film(theme, when, ts, session, out, start=6.0, dur=12.0, fps=15):
    with sync_playwright() as p:
        b=p.chromium.launch()
        c=b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,timezone_id='America/Chicago',has_touch=True,is_mobile=True,
            user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')
        c.route('**/*supabase*/**', lambda r: r.abort())
        pg=c.new_page(); pg.clock.install(time=when)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        init={'bpdiary.settings.v1':{'name':'Sheri','setupDone':True},'bpdiary.look':'winter','bpdiary.theme':theme,
              'bpdiary.readings.v1':[{'id':'r1','ts':ts,'date':'2026-12-28','session':session,'sys':128,'dia':77,'pulse':70}]}
        pg.add_init_script("const d=%s;if(!sessionStorage.getItem('seeded')){for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]));sessionStorage.setItem('seeded','1');sessionStorage.setItem('bpdiary.gate.skipped','1')}"%json.dumps(init))
        pg.goto('http://localhost:4175/index.html'); pg.clock.run_for(8000); pg.wait_for_timeout(2500)
        print(out, 'scene', pg.locator('[data-testid=winter-scene]').count(), 'anims', pg.evaluate("document.getAnimations().length"), 'look', pg.evaluate("document.documentElement.dataset.look+'/'+('winter' in document.documentElement.dataset)"), errs[:2])
        pg.evaluate("window.__a=document.getAnimations().filter(a=>a.playState==='running'); window.__a.forEach(a=>a.pause())")
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(fps),'-c:v','mjpeg','-i','-','-vf','scale=590:-2:flags=lanczos','-c:v','libx264','-pix_fmt','yuv420p','-crf','21','-r','30',out],stdin=subprocess.PIPE)
        for i in range(int(dur*fps)):
            pg.evaluate("t=>window.__a.forEach(a=>{a.currentTime=t})",(start+i/fps)*1000)
            ff.stdin.write(pg.screenshot(type='jpeg',quality=92))
        ff.stdin.close(); ff.wait(); b.close()
w=sys.argv[1]
if w=='day': film('light','2026-12-28T09:05:00-06:00','2026-12-28T14:40:00.000Z','morning','Winter lake day (real app).mp4')
else: film('dark','2026-12-28T21:05:00-06:00','2026-12-29T02:36:00.000Z','evening','Winter lake night (real app).mp4')
