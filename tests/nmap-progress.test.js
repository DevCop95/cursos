import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProgress, loadState } from '../js/state.js';
import { computeProgress, lessonFocus, savedStepsLabel, mergeSteps, applyProgressReset } from '../js/lab.js';
import { COURSE } from '../js/content.js';
import { courseState } from '../js/lib/roadmap.js';

const old = '2025-08-02T12:00:00Z';
const reset = '2025-11-01T00:00:00Z';
const recent = '2026-04-09T14:00:00Z';
const email = 'alumno@example.org';
const mixed = ' Alumno@Example.org ';
const record = (labs, date = old) => ({ completedLabs: labs, completedAt: date });

test('al empezar aún no hay progreso y una práctica cuenta sin acreditar la lección', () => {
  const first = computeProgress({});
  assert.equal(first.started, false);
  assert.equal(savedStepsLabel(first), '');
  assert.equal(lessonFocus().step, 'ipconfig');
  const p = computeProgress({ipconfig: recent});
  assert.equal(p.started, true);
  assert.equal(p.percent, 0);
  assert.equal(courseState(COURSE.id,{[COURSE.id]:p}), 'doing');
  assert.equal(savedStepsLabel(p), '1 paso guardado');
  assert.equal(lessonFocus({ipconfig: recent}).step,'ping');
});

test('v1 descarta la sesión y transforma cada laboratorio una sola vez por cuenta', t => {
  const other = 'otra@example.org';
  let raw = JSON.stringify({version:1,session:{invalid:true},studentProgress:{
    [mixed]:record(['lab-1','lab-1','desconocido','constructor']),
    [other]: record(['lab-2','lab-3']), broken: {completedLabs:'lab-1'}
  }});
  const previous = globalThis.localStorage;
  globalThis.localStorage = {getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
  t.after(()=>{if(previous===undefined) delete globalThis.localStorage;else globalThis.localStorage=previous;});
  const s=loadState();
  assert.equal(s.session,null);
  assert.equal(s.version,2);
  assert.ok(!raw.includes('invalid'));
  assert.deepEqual(s.progress[email].steps,{'nmap-basic':old,'nmap-sv':old});
  assert.deepEqual(s.progress[other].steps,{ipconfig:old,ping:old,whoami:old,netstat:old});
  assert.equal(s.progress[other].completedAt, undefined);
  assert.deepEqual(loadState().progress,s.progress);
});

test('v2 combina variantes de correo y nube sin duplicar ni perder las fechas más antiguas', () => {
  const local=normalizeProgress({[mixed]:{steps:{ipconfig:old}},[email]:{steps:{ipconfig:recent,ping:recent}}});
  const merged=mergeSteps(local[email].steps,{'q-p1-1':recent,ipconfig:recent});
  assert.equal(merged.ipconfig,old);
  assert.equal(computeProgress(merged).nextLesson.id,'p1-2');
  assert.deepEqual(normalizeProgress(local),local);
});

test('se conservan los pasos adelantados y solo se pide la pregunta al llegar a su lección', () => {
  const s=normalizeProgress({}, {[email]:record(['lab-1'])})[email].steps;
  const p=computeProgress(s);
  assert.equal(p.percent,0);
  assert.equal(savedStepsLabel(p),'2 pasos guardados');
  assert.deepEqual(p.partial.map(x=>x.id),['p2-1','p2-2']);
  for(const l of COURSE.syllabus[0].lessons) for(const k of l.requires) s[k]=recent;
  assert.equal(lessonFocus(s).step,'q-p2-1');
  s['q-p2-1']=recent;
  assert.equal(lessonFocus(s).step,'q-p2-2');
  assert.equal(s['nmap-sv'],old);
});

test('un reinicio tiene prioridad sobre las copias antiguas, incluso sin fecha', () => {
  const a={[email]:{steps:{ipconfig:recent},resetAt:reset}};
  const b={[mixed]:{steps:{ping:old},completedAt:old}};
  for (const input of [{...a,...b},{...b,...a}]) {
    const r=normalizeProgress(input,{[email]:{completedLabs:['lab-1']}})[email];
    assert.deepEqual(r.steps,{ipconfig:recent});
    assert.ok(!r.completedAt);
  }
  const undated=normalizeProgress({}, {[email]:{completedLabs:['lab-1']}})[email];
  assert.equal(computeProgress(undated.steps).started,true);
  assert.deepEqual(applyProgressReset(undated,reset).steps,{});
});

test('un curso terminado se mantiene al incorporar prácticas anteriores', () => {
  const steps=Object.fromEntries(COURSE.syllabus.flatMap(m=>m.lessons.flatMap(l=>l.requires.map(k=>[k,recent]))));
  const r=normalizeProgress({[email]:{steps,completedAt:recent}}, {[mixed]:record(['lab-1','lab-2'])})[email];
  const p=computeProgress(r.steps);
  assert.equal(r.completedAt,recent);
  assert.equal(p.percent,100);
  assert.equal(p.nextLesson,null);
  assert.deepEqual(p.partial,[]);
});
