const test=require('node:test'),assert=require('node:assert/strict'),m=require('../prc-synthetic.js');
test('synthetic boundaries and geometry',()=>{assert.deepEqual([0,499,500,999,1000,1199,1200,1999,2000].map(t=>m.active(m.fixtures.A,t)),[0,0,1,1,-1,-1,2,2,-1]);assert.deepEqual(m.geometry(m.fixtures.A),[[0,50,96],[50,50,80],[120,80,64]]);assert.equal(m.active(m.fixtures.B,500),0);});
test('invalid input rejected',()=>{for(const n of [[],[[0,0,60]],[[NaN,1,60]],[[0,1,128]],[[0,Infinity,60]]]){assert.equal(m.valid(n),false);assert.throws(()=>m.geometry(n));}});
