import React, {useEffect, useState, useRef} from 'react';
import TimezoneSelect from 'react-timezone-select';
import { DateTime } from 'luxon';
import isCron from 'cron-validator';

const API = process.env.REACT_APP_API_URL || 'http://localhost:4000';

function ScheduleRow({row, onChange, onRemove}){
  return (
    <div style={{display:'flex',gap:8,alignItems:'center'}}>
      <input value={row.cron} placeholder="cron" onChange={e=>onChange({...row, cron:e.target.value})} />
      <select value={row.status} onChange={e=>onChange({...row, status:e.target.value})}>
        <option value="awake">awake</option>
        <option value="working">working</option>
        <option value="available">available</option>
        <option value="offline">offline</option>
      </select>
      <button onClick={onRemove}>Remove</button>
    </div>
  );
}

export default function App(){
  const [users, setUsers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [poll, setPoll] = useState(0);
  const pollRef = useRef();

  useEffect(()=>{ fetchUsers(); pollRef.current = setInterval(()=>setPoll(p=>p+1), 30000); return ()=>clearInterval(pollRef.current); }, []);
  useEffect(()=>{ if(poll>0) fetchUsers(); }, [poll]);

  async function fetchUsers(){
    const res = await fetch(API + '/users');
    const data = await res.json();
    setUsers(data);
  }

  function createEmptyUser(){
    return { id: null, name: '', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', schedules: [] };
  }

  async function saveUser(u){
    // basic validation
    if(!u.name) return alert('name required');
    for(const s of u.schedules||[]){
      if(!isCron.isValidCron(s.cron, {seconds:false})){
        if(!confirm('One of the cron expressions looks invalid. Save anyway?')) return;
      }
    }
    const res = await fetch(API + '/users', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(u)});
    const saved = await res.json();
    setEditing(null);
    fetchUsers();
  }

  async function removeUser(id){
    if(!confirm('Delete user?')) return;
    await fetch(API + '/users/' + id, { method:'DELETE' });
    fetchUsers();
  }

  return (
    <div style={{padding:20,fontFamily:'system-ui,Segoe UI,Roboto'}}>
      <h1>Team Presence Board</h1>
      <div style={{display:'flex',gap:20}}>
        <div style={{flex:1}}>
          <h2>Team</h2>
          <table style={{width:'100%',borderCollapse:'collapse'}}>
            <thead>
              <tr><th>Name</th><th>Local time</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {users.map(u=> (
                <tr key={u.id} style={{borderTop:'1px solid #eee'}}>
                  <td>{u.name}</td>
                  <td>{DateTime.fromISO(u.localTime).toLocaleString(DateTime.DATETIME_MED)}</td>
                  <td>{u.currentStatus}</td>
                  <td>
                    <button onClick={()=>setEditing(u)}>Edit</button>
                    <button onClick={()=>removeUser(u.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button style={{marginTop:10}} onClick={()=>setEditing(createEmptyUser())}>Add member</button>
        </div>
        <div style={{width:420}}>
          <h2>{editing ? (editing.id ? 'Edit member' : 'Add member') : 'Member editor'}</h2>
          {editing ? (
            <div>
              <div style={{marginBottom:8}}>
                <label>Name</label><br />
                <input value={editing.name} onChange={e=>setEditing({...editing, name:e.target.value})} />
              </div>
              <div style={{marginBottom:8}}>
                <label>Timezone</label>
                <TimezoneSelect value={{value: editing.timezone}} onChange={tz=>setEditing({...editing, timezone: tz.value || tz})} />
              </div>
              <div>
                <label>Schedules</label>
                {(editing.schedules||[]).map((s,i)=> (
                  <ScheduleRow key={i} row={s} onChange={row=>{
                    const copy = [...editing.schedules]; copy[i] = row; setEditing({...editing, schedules: copy});
                  }} onRemove={()=>{ const copy = [...editing.schedules]; copy.splice(i,1); setEditing({...editing, schedules:copy}); }} />
                ))}
                <button onClick={()=>setEditing({...editing, schedules: [...(editing.schedules||[]), {cron:'0 9 * * 1-5', status:'working'}]})}>Add schedule</button>
              </div>
              <div style={{marginTop:10}}>
                <button onClick={()=>saveUser(editing)}>Save</button>
                <button onClick={()=>setEditing(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div>Choose a user to edit or add a new member.</div>
          )}
        </div>
      </div>
    </div>
  );
}