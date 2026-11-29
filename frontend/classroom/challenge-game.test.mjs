import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, gameAct, gameView, gameResult } from './challenge-game.js';
import { meterVoltage } from './model.js';

function submit(g, volts) {
  gameAct(g,'verify',String(volts));
  assert.equal(g.slot,'verifying');
  assert.equal(g.verdict,null);
  gameAct(g,'finish-verify');
}

test('a single internal break leaves the supply across the gap and zero volts across the intact resistor', () => {
  for(const supply of [2.5,3,4.5,6]) {
    const circuit={supply,r1:30,r2:60,closed:true};
    const voltage=(red,black,openPart,closed=true)=>meterVoltage({...circuit,red,black,openPart,closed});
    assert.ok(Math.abs(voltage('B','C',null)-supply*2/3)<1e-10);
    for (const openPart of ['甲','乙']) {
      const a=voltage('A','B',openPart);
      const b=voltage('B','C',openPart);
      assert.deepEqual([a,b],openPart==='甲'?[supply,0]:[0,supply]);
      assert.equal(voltage('A','C',openPart),a+b);
      assert.equal(voltage('C','A',openPart),-supply);
      assert.equal(voltage('A','C',openPart,false),null);
      assert.equal(voltage('B','B',openPart),0);
    }
  }
});

test('the first prediction switches the prewired meter from 甲 to 乙 before marking', () => {
  const g=newGame();
  const before=gameView(g).bench;
  assert.deepEqual([before.red,before.black,before.interactive],['A','B',false]);
  submit(g,1.5);
  assert.equal(g.verdict,'wrong');
  assert.match(g.feedback.msg,/1.5.*2.8/);
  const after=gameView(g).bench;
  assert.deepEqual([after.red,after.black,meterVoltage(after)],['B','C',2.8]);
  submit(g,2.8);
  assert.equal(g.slot,'passed');
  assert.equal(gameResult(g)[0].assisted,true);
});

test('all variants measure two segments before unlocking the unknown total; the fault needs evidence', () => {
  for(let round=0;round<4;round++){
    const g=newGame(round);
    const first=gameView(g).bench;
    submit(g,(first.supply-meterVoltage(first)).toFixed(1));
    gameAct(g,'next');
    const a=gameView(g).bench;
    assert.equal(a.maskSupply,true);
    assert.equal(a.maskResistance,true);
    gameAct(g,'read-b');
    assert.equal(g.slot,'reading-b');
    assert.doesNotMatch(gameView(g).body,/game-answer/);
    gameAct(g,'finish-read');
    const b=gameView(g).bench;
    assert.deepEqual([b.red,b.black],['B','C']);
    submit(g,(meterVoltage(a)+meterVoltage(b)).toFixed(1));
    const total=gameView(g).bench;
    assert.deepEqual([total.red,total.black],['A','C']);
    assert.ok(meterVoltage(total)<=total.range);
    gameAct(g,'next');
    gameAct(g,round%2?'map-2':'map-1');
    assert.equal(g.slot,'reason');
    gameAct(g,'path');
    gameAct(g,'next');
    gameAct(g,round%2?'fault-b':'fault-a');
    gameAct(g,'two-add');
    assert.equal(gameView(g).finished,false);
    gameAct(g,'drops');
    assert.equal(gameView(g).finished,true);
    assert.deepEqual(gameResult(g).map(item=>item.assisted),[false,false,false,true]);
    gameAct(g,'new-round');
    assert.equal(g.stage,0);
    assert.equal(g.round,(round+1)%4);
  }
});
