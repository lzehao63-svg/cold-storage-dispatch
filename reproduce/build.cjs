'use strict';
// Use after replay.cjs to refresh the public demo. Do not embed workbook files.
const fs = require('node:fs'), path = require('node:path');
const {readSource,checkRun,scenarios} = require('./verify.cjs');
const [source,results,target] = process.argv.slice(2);
if (!source || !results || !target) throw Error('node reproduce/build.cjs observations.js replay-output replay-data.js');
const records = readSource(source);
const docs = scenarios(records.avg).map(({label})=>JSON.parse(fs.readFileSync(path.join(results,label+'.json'),'utf8')));
checkRun(records,docs,true);
const tariff = JSON.parse(fs.readFileSync(source,'utf8').split('=',2)[1].split(';')[0]).tariff;
const scenes=docs.map(({result,avg,temp,estimate})=>({result,avg,temp,estimate}));
fs.writeFileSync(target,'const pack='+JSON.stringify({tariff,scenes}).replace(/</g,'\\u003c')+';\n');
