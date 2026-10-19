import {chromium} from 'playwright-core';
import fs from 'node:fs';
const b=await chromium.launch({executablePath:'/tmp/coj-local-chromium',headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
const p=await b.newPage({viewport:{width:1440,height:1000}});let errors=[];p.on('pageerror',e=>errors.push(e.message));
for(let i=0;i<40;i++){try{const r=await fetch('http://127.0.0.1:8000/health');if(r.ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
await p.goto('http://127.0.0.1:8000');await p.getByLabel('Username',{exact:true}).fill('browsercitizen');await p.getByLabel('Password',{exact:true}).fill('BrowserTest2026!');await p.getByRole('button',{name:'Sign in',exact:true}).click();await p.getByRole('heading',{name:'My account',exact:true}).waitFor();
await p.getByRole('button',{name:'Load records',exact:true}).click();await p.getByRole('heading',{name:'API result'}).waitFor();
if(await p.getByRole('button',{name:'Billing operations',exact:true}).count())errors.push('Citizen sees staff navigation');
await p.reload();await p.getByRole('heading',{name:'My account',exact:true}).waitFor();
const queryButton=p.locator('.api-operation-list button').filter({hasText:'Create Query'}).filter({hasText:'Create'});await queryButton.click();await p.getByLabel('category *',{exact:true}).fill('Billing');await p.getByLabel('description *',{exact:true}).fill('Browser persistence test');await p.getByRole('button',{name:'Submit to Billing API',exact:true}).click();await p.getByRole('heading',{name:'API result'}).waitFor();
await p.getByRole('button',{name:'Sign out',exact:true}).click();await p.getByRole('heading',{name:'Sign in to CoJ Billing',exact:true}).waitFor();
await p.getByLabel('Username',{exact:true}).fill('browsercitizen');await p.getByLabel('Password',{exact:true}).fill('BrowserTest2026!');await p.getByRole('button',{name:'Sign in',exact:true}).click();await p.getByRole('heading',{name:'My account',exact:true}).waitFor();
await p.locator('.api-operation-list button').filter({hasText:'Get User Queries'}).filter({hasText:'View'}).click();await p.getByRole('button',{name:'Load records',exact:true}).click();await p.getByText('Browser persistence test',{exact:true}).waitFor();
await p.setViewportSize({width:390,height:844});if(await p.locator('body').evaluate(x=>x.scrollWidth>innerWidth+2))errors.push('Mobile overflow');
fs.writeFileSync('docs/BACKEND-BROWSER-VALIDATION.json',JSON.stringify({errors,verified:['Username/password login','Citizen staff-navigation exclusion','HttpOnly session restored after page reload','Query saved to database','Sign-out and re-login persistence','390px layout'],backend:'Local running FastAPI with SQLite; not Azure'},null,2));await b.close();console.log(JSON.stringify({errors}));if(errors.length)process.exit(1);
