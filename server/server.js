const express = require('express');
const cors = require('cors');
const { Low } = require('lowdb');
const { JSONFile } = require('lowdb/node');
const { nanoid } = require('nanoid');
const cronParser = require('cron-parser');
const { DateTime } = require('luxon');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

const file = path.join(__dirname, 'db.json');
const adapter = new JSONFile(file);
const db = new Low(adapter, { users: [] });

async function initDB(){
  await db.read();
  db.data = db.data || { users: [] };
  await db.write();
}
initDB();

function getCurrentStatusForUser(user){
  // User.schedules: [{cron: '0 9 * * 1-5', status: 'working'}]
  // Evaluate schedules in user's timezone. Later schedules with later 'next' time precedence.
  const nowUtc = DateTime.utc();
  let active = null;
  for(const s of user.schedules || []){
    try{
      // Use the user's timezone to get the current local datetime
      // We'll test whether the cron expression 'matches' right now by computing the previous and next occurrence
      const zoneNow = nowUtc.setZone(user.timezone || 'UTC');
      const opts = { currentDate: zoneNow.toJSDate(), tz: user.timezone };
      // cron-parser doesn't support zone by name reliably, so parse in UTC then compare local fields
      const interval = cronParser.parseExpression(s.cron, { currentDate: zoneNow.toJSDate() });
      const prev = DateTime.fromJSDate(interval.prev().toDate(), { zone: user.timezone });
      const next = DateTime.fromJSDate(interval.next().toDate(), { zone: user.timezone });
      // If the previous occurrence is very recent (within schedule granularity) assume it's active.
      // Simpler approach: choose the schedule whose most recent run is the newest.
      const prevMillis = prev.toMillis();
      if(!active || prevMillis > active.prevMillis){
        active = { status: s.status, prevMillis };
      }
    }catch(e){
      // invalid cron -> skip
      console.warn('invalid cron', s.cron, e.message);
    }
  }
  return active ? active.status : 'offline';
}

app.get('/users', async (req,res)=>{
  await db.read();
  const users = db.data.users.map(u => ({
    id: u.id, name: u.name, timezone: u.timezone, schedules: u.schedules || [],
    currentStatus: getCurrentStatusForUser(u),
    localTime: DateTime.utc().setZone(u.timezone || 'UTC').toISO()
  }));
  res.json(users);
});

app.post('/users', async (req,res)=>{
  const user = req.body;
  if(!user.name) return res.status(400).json({error:'name required'});
  await db.read();
  if(!user.id) user.id = nanoid();
  const idx = db.data.users.findIndex(u => u.id === user.id);
  if(idx !== -1){
    db.data.users[idx] = user;
  } else db.data.users.push(user);
  await db.write();
  res.json(user);
});

app.delete('/users/:id', async (req,res)=>{
  await db.read();
  db.data.users = db.data.users.filter(u => u.id !== req.params.id);
  await db.write();
  res.json({ok:true});
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, ()=> console.log('Server listening on', PORT));