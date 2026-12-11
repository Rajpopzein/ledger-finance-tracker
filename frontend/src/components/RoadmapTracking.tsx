import {useEffect,useState} from 'react'
import {Alert,Box,Button,Dialog,DialogActions,DialogContent,DialogTitle,LinearProgress,MenuItem,Paper,Stack,TextField,Typography} from '@mui/material'
import {Link as RouterLink} from 'react-router-dom'
import {api} from '../api/client'
import type {RoadmapData,RoadmapGoal,RoadmapGoalInput,RoadmapMonth,RoadmapSavingsOptions} from '../types'

const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2})
const monthFormat=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})
const dateFormat=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'UTC'})
const money=(value:number)=>currency.format(value)
const labelMonth=(value:string)=>monthFormat.format(new Date(value))

function GoalDialog({debts,onClose,onSaved}:{debts:RoadmapData['debts'];onClose:()=>void;onSaved:()=>void}){
  const [kind,setKind]=useState<RoadmapGoalInput['kind']>('savings')
  const [title,setTitle]=useState('')
  const [reason,setReason]=useState('')
  const [target,setTarget]=useState('')
  const [dueDate,setDueDate]=useState('')
  const [priority,setPriority]=useState('1')
  const [debtId,setDebtId]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')

  async function save(){
    setBusy(true)
    setError('')
    try{
      await api.addRoadmapGoal({kind,title:title.trim(),reason:reason.trim(),target:Number(target),due_date:dueDate,
        priority:Number(priority),debt_id:kind==='debt'?Number(debtId):undefined})
      onSaved()
      onClose()
    }catch(e){
      setError(e instanceof Error?e.message:'Could not save your goal.')
    }finally{
      setBusy(false)
    }
  }

  return <Dialog open onClose={busy?undefined:onClose} fullWidth maxWidth="sm">
    <Box component="form" onSubmit={e=>{e.preventDefault();void save()}}>
      <DialogTitle>Add a goal</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{pt:.5}}>
          {error&&<Alert severity="error">{error}</Alert>}
          <TextField select label="Goal type" value={kind} onChange={e=>{setKind(e.target.value as RoadmapGoalInput['kind']);setTarget('')}}>
            <MenuItem value="savings">Savings</MenuItem>
            <MenuItem value="debt" disabled={!debts.length}>Debt payments</MenuItem>
          </TextField>
          <TextField required label="Goal name" value={title} inputProps={{maxLength:100}} onChange={e=>setTitle(e.target.value)}/>
          <TextField required label="Why does this matter?" value={reason} multiline minRows={2} inputProps={{maxLength:500}} onChange={e=>setReason(e.target.value)}/>
          {kind==='debt'&&<TextField required select label="Debt" value={debtId} onChange={e=>{
            const id=e.target.value
            setDebtId(id)
            setTarget(String(debts.find(debt=>debt.id===Number(id))?.outstanding||''))
          }}>
            {debts.map(debt=><MenuItem key={debt.id} value={String(debt.id)}>{debt.lender}</MenuItem>)}
          </TextField>}
          <TextField required label="Target amount (₹)" type="number" inputProps={{min:.01,step:.01}} value={target} onChange={e=>setTarget(e.target.value)}/>
          <TextField required label="Target date" type="date" InputLabelProps={{shrink:true}} value={dueDate} onChange={e=>setDueDate(e.target.value)}/>
          <TextField required label="Priority" type="number" helperText="1 is highest. Savings go to higher-priority goals first."
            inputProps={{min:1,max:20,step:1}} value={priority} onChange={e=>setPriority(e.target.value)}/>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy||!title.trim()||!reason.trim()}>Save goal</Button>
      </DialogActions>
    </Box>
  </Dialog>
}

function EditTargetDialog({goal,onClose,onSaved}:{goal:RoadmapGoal;onClose:()=>void;onSaved:()=>void}){
  const [amount,setAmount]=useState(String(goal.target))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')

  async function save(){
    setBusy(true)
    setError('')
    try{
      await api.updateRoadmapGoalTarget(goal.id,Number(amount))
      onSaved()
      onClose()
    }catch(e){
      setError(e instanceof Error?e.message:'Could not update the goal amount.')
    }finally{
      setBusy(false)
    }
  }

  return <Dialog open onClose={busy?undefined:onClose} fullWidth maxWidth="xs">
    <Box component="form" onSubmit={e=>{e.preventDefault();void save()}}>
      <DialogTitle>Edit goal amount</DialogTitle>
      <DialogContent>
        <Stack spacing={1.4} sx={{pt:.5}}>
          <Typography fontWeight={750}>{goal.title}</Typography>
          {error&&<Alert severity="error">{error}</Alert>}
          <TextField required autoFocus fullWidth label="Target amount (₹)" type="number"
            inputProps={{min:.01,step:.01}} value={amount} onChange={e=>setAmount(e.target.value)}
            helperText="Recorded progress and saved monthly check-ins are preserved."/>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy||Number(amount)<=0}>Save amount</Button>
      </DialogActions>
    </Box>
  </Dialog>
}

function CheckInDialog({step,goals,onClose,onChanged}:{step:RoadmapMonth;goals:RoadmapGoal[];onClose:()=>void;onChanged:()=>void}){
  const [options,setOptions]=useState<RoadmapSavingsOptions|null>(null)
  const [goalId,setGoalId]=useState('')
  const [amount,setAmount]=useState('')
  const [transfer,setTransfer]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const canCheck=step.status!=='In progress'
  const savingsGoals=goals.filter(goal=>goal.kind==='savings')

  useEffect(()=>{
    let active=true
    api.roadmapSavings(step.month).then(result=>{if(active)setOptions(result)}).catch(e=>{
      if(active)setError(e instanceof Error?e.message:'Could not load savings records.')
    })
    return()=>{active=false}
  },[step.month])

  async function update(action:()=>Promise<unknown>,close=false){
    setBusy(true)
    setError('')
    try{
      await action()
      if(!close)setOptions(await api.roadmapSavings(step.month))
      onChanged()
      if(close)onClose()
      setTransfer('')
    }catch(e){
      setError(e instanceof Error?e.message:'Could not update this month.')
    }finally{
      setBusy(false)
    }
  }

  return <Dialog open onClose={busy?undefined:onClose} fullWidth maxWidth="sm">
    <DialogTitle>{labelMonth(step.month)} check-in</DialogTitle>
    <DialogContent>
      <Stack spacing={1.4} sx={{pt:.5}}>
        {error&&<Alert severity="error">{error}</Alert>}
        <Typography>Recorded debt payments {money(step.debt_paid)} of {money(step.debt_target)}.</Typography>
        <Typography>Confirmed savings {money(step.saved)} of {money(step.savings_target)}.</Typography>
        <Button component={RouterLink} to="/debts" sx={{alignSelf:'flex-start'}}>Record or review debt payments</Button>
        {savingsGoals.length>0&&<TextField select label="Savings goal" value={goalId} onChange={e=>{
          setGoalId(e.target.value)
          const recorded=options?.manual.find(item=>item.goal_id===Number(e.target.value))
          setAmount(recorded?String(recorded.amount):'')
          setTransfer('')
        }}>
          {savingsGoals.map(goal=><MenuItem key={goal.id} value={String(goal.id)}>{goal.title}</MenuItem>)}
        </TextField>}
        {!savingsGoals.length&&<Typography color="text.secondary">Add a savings goal to record savings for this month.</Typography>}
        {!!goalId&&!!options?.transfers.length&&<>
          <TextField select label="Confirmed outgoing transfer" value={transfer} onChange={e=>setTransfer(e.target.value)}>
            {options.transfers.map(item=><MenuItem key={item.id} value={String(item.id)}>
              {item.date} · {item.label} · {money(item.amount)}{item.goal_id?' · linked':''}
            </MenuItem>)}
          </TextField>
          <Button disabled={busy||!transfer} variant="outlined" onClick={()=>update(()=>api.linkRoadmapSaving(step.month,Number(goalId),Number(transfer)))}>
            Confirm transfer for this goal
          </Button>
          {options.transfers.some(item=>item.id===Number(transfer)&&item.goal_id!==null)&&
            <Button disabled={busy} onClick={()=>update(()=>api.linkRoadmapSaving(step.month,null,Number(transfer)))}>Remove savings link</Button>}
        </>}
        {!!goalId&&<>
          <TextField label="Savings outside Ledger (₹)" type="number" inputProps={{min:0,step:.01}} value={amount} onChange={e=>setAmount(e.target.value)}
            helperText="Enter the total for this goal and month. Exclude transfers linked above."/>
          <Button disabled={busy||amount===''||Number(amount)<0} variant="outlined" onClick={()=>update(()=>api.recordRoadmapSaving(step.month,Number(goalId),Number(amount)))}>
            Save outside savings amount
          </Button>
        </>}
        {!canCheck&&<Typography color="text.secondary">Final check-in opens at the end of the month.</Typography>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button disabled={busy} onClick={onClose}>Close</Button>
      {canCheck&&<Button disabled={busy||!options} variant="contained" onClick={()=>update(()=>api.checkInRoadmap(step.month),true)}>Confirm check-in</Button>}
    </DialogActions>
  </Dialog>
}

export default function RoadmapTracking({data,onChanged}:{data:RoadmapData;onChanged:()=>void}){
  const [adding,setAdding]=useState(false)
  const [activeMonth,setActiveMonth]=useState('')
  const [editing,setEditing]=useState<RoadmapGoal|null>(null)
  const step=data.tracked_months.find(item=>item.month===activeMonth)
  return <Stack component="section" aria-label="Goals and check-ins" spacing={2}>
    <Paper variant="outlined" sx={{p:2}}>
      <Stack spacing={1.3}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
          <Typography variant="h2">Your goals</Typography>
          <Button onClick={()=>setAdding(true)} variant="contained">Add goal</Button>
        </Stack>
        {!data.goals.length&&<Typography color="text.secondary">Set a target, deadline, and reason to see how it fits your plan.</Typography>}
        {data.goals.map(goal=><Box key={goal.id} sx={{pt:1.4,borderTop:1,borderColor:'divider'}}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={.5}>
            <Typography fontWeight={800} sx={{overflowWrap:'anywhere'}}>{goal.title}</Typography>
            <Button size="small" onClick={()=>setEditing(goal)} aria-label={`Edit amount for ${goal.title}`}>Edit amount</Button>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{overflowWrap:'anywhere'}}>{goal.reason}</Typography>
          <Typography variant="body2" sx={{mt:.5}}>{money(goal.actual)} of {money(goal.target)} · Due {dateFormat.format(new Date(goal.due_date))} · Priority {goal.priority}</Typography>
          <LinearProgress variant="determinate" value={Math.min(100,goal.actual/goal.target*100)} sx={{my:.7}}/>
          <Typography variant="caption" color="text.secondary">
            {goal.actual>=goal.target?'Target met':data.steps.length
              ? (goal.actual+goal.projected_by_deadline>=goal.target?'On track in this projection':`${money(goal.target-goal.actual-goal.projected_by_deadline)} still unallocated by the deadline in this forecast`)
              :'Projection unavailable until the data gaps are resolved'}
          </Typography>
        </Box>)}
      </Stack>
    </Paper>
    {data.tracked_months.length>0&&<Paper variant="outlined" sx={{p:2}}>
      <Typography variant="h2" sx={{mb:1.1}}>Monthly check-ins</Typography>
      {data.tracked_months.map(item=><Stack key={item.month} direction={{xs:'column',sm:'row'}} alignItems={{sm:'center'}} justifyContent="space-between" gap={.6} sx={{py:1.2,borderTop:1,borderColor:'divider'}}>
        <Box>
          <Typography fontWeight={800}>{labelMonth(item.month)} · {item.status}</Typography>
          <Typography variant="body2" color="text.secondary">Debt paid {money(item.debt_paid)} / {money(item.debt_target)} · Saved {money(item.saved)} / {money(item.savings_target)}</Typography>
          {item.status==='Shortfall'&&<Typography variant="body2" color="warning.main">Shortfall · Debt {money(item.debt_shortfall)} · Savings {money(item.savings_shortfall)}</Typography>}
        </Box>
        {item.status!=='Upcoming'&&<Button variant="outlined" onClick={()=>setActiveMonth(item.month)}>
          {item.status==='In progress'?'Record progress':item.status==='Check-in due'?'Check in':'View check-in'}
        </Button>}
      </Stack>)}
    </Paper>}
    {editing&&<EditTargetDialog goal={editing} onClose={()=>setEditing(null)} onSaved={onChanged}/>}
    {adding&&<GoalDialog debts={data.debts} onClose={()=>setAdding(false)} onSaved={onChanged}/>}
    {step&&<CheckInDialog step={step} goals={data.goals} onClose={()=>setActiveMonth('')} onChanged={onChanged}/>}
  </Stack>
}
