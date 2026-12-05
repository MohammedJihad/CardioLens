const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
function moduleFrom(file) {
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  vm.runInNewContext(out, { exports, process: { env: {} }, AbortController, setTimeout, clearTimeout, DOMException });
  return exports;
}
test('wire validation rejects invalid probabilities and malformed explanations', () => {
  const { validPrediction } = moduleFrom('src/lib/api.ts');
  const good = {model_score:0.4, default_threshold:0.5, selected_threshold:0.2, above_default_threshold:false, model:'RF', score_band:'Moderate model score', disclaimer:'Educational', top_positive_factors:[{feature:'Age',direction:'up',magnitude:0.1}],top_negative_factors:[]};
  assert.equal(validPrediction(good),true);
  for (const model_score of [NaN, Infinity, -0.1, 1.1, '0.4', null]) assert.equal(validPrediction({...good,model_score}),false);
  assert.equal(validPrediction({...good,top_positive_factors:[{feature:'Age',direction:'down',magnitude:0.1}]}),false);
  assert.equal(validPrediction({...good,top_negative_factors:null}),false);
});
test('verified categories preserve numeric contract and source semantics', () => {
  const { FIELDS } = moduleFrom('src/components/try/field-config.ts');
  const label = (name, value) => FIELDS.find(f=>f.name===name).options.find(o=>o.value===value).label;
  assert.match(label('cp',0),/asymptomatic/);
  assert.match(label('cp',3),/typical angina/);
  assert.match(label('slope',2),/upsloping/);
  assert.match(label('restecg',1),/normal/);
  assert.match(label('thal',2),/normal/);
  assert.equal(FIELDS.length,13);
});

test('snapshots and provenance copies cannot drift from their sources', () => {
  const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  assert.equal(read('src/data/reports-summary.json'), read('../web-data/reports-summary.json'));
  assert.deepEqual(JSON.parse(read('src/data/provenance.json')), JSON.parse(read('../docs/evolution/provenance.json')));
});

test('category labels come from the same meaning table as the Python schema', () => {
  const { FIELDS } = moduleFrom('src/components/try/field-config.ts');
  const schema = fs.readFileSync('../src/schema.py', 'utf8');
  for (const name of ['cp', 'slope', 'restecg', 'thal']) {
    for (const opt of FIELDS.find(f => f.name === name).options) {
      const meaning = opt.label.split('—')[1].trim();
      assert.ok(schema.includes(`${opt.value}: "${meaning}"`), `${name}=${opt.value} "${meaning}" not in CANONICAL_MEANING`);
    }
  }
});

test('source files contain no UTF-8 mojibake', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  for (const f of walk('src').filter(f => /\.(tsx?|json|css)$/.test(f))) {
    assert.ok(!/â€|Ã[\u0080-¿]/.test(fs.readFileSync(f, 'utf8')), `mojibake in ${f}`);
  }
});
