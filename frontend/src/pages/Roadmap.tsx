import {useEffect,useState} from 'react'
import {Alert,Box,Button,MenuItem,Paper,Skeleton,Stack,TextField,Typography} from '@mui/material'
import {Link as RouterLink} from 'react-router-dom'
import {api} from '../api/client'
import {useAppData} from '../appData'
import FinanceResponse from '../components/FinanceResponse'
import RoadmapTracking from '../components/RoadmapTracking'
import type {RoadmapData,RoadmapStep,RoadmapStrategy} from '../types'

const formatMoney=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2})
const formatMonth=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})
const money=(amount:number)=>formatMoney.format(amount)
const month=(value:string)=>formatMonth.format(new Date(value))

function Milestone({step,index,cumulative}:{step:RoadmapStep;index:number;cumulative:number}){
  return <Box component="li" sx={{position:'relative',pl:{xs:4,sm:5},pb:2.2,borderLeft:2,borderColor:'divider','&:last-child':{pb:0,borderColor:'transparent'}}}>
    <Box aria-hidden sx={{position:'absolute',left:-15,top:17,borderRadius:'50%',width:28,height:28,display:'grid',placeItems:'center',bgcolor:'primary.main',color:'primary.contrastText',fontWeight:800}}>{index+1}</Box>
    <Paper variant="outlined" sx={{p:{xs:1.6,sm:2.2}}}>
      <Stack spacing={1.15}>
        <Typography variant="h3" sx={{fontSize:'1.12rem',fontWeight:800}}>{month(step.month)}</Typography>
        {'shortfall' in step?<Alert severity="warning">
          Minimum payments of {money(step.minimums)} exceed planned monthly capacity by {money(step.shortfall)}. Review your spending or payment terms before continuing.
        </Alert>:<>
          <Box sx={{display:'grid',gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',md:'repeat(4,minmax(0,1fr))'},gap:1.4}}>
            {[
              ['Minimum payments',step.minimums],['Extra debt payment',step.extra_debt],
              ['Save this month',step.savings],['Remaining debt',step.remaining_debt],
            ].map(([label,value])=><Box key={label}>
              <Typography variant="caption" color="text.secondary">{label}</Typography>
              <Typography fontWeight={800}>{money(Number(value))}</Typography>
            </Box>)}
          </Box>
          {step.targets.map((target,index)=><Typography key={index} variant="body2">
            {money(target.amount)} extra toward {target.lender}{target.cleared?' · projected payoff':''}
          </Typography>)}
          <Stack direction="row" justifyContent="space-between" alignItems="baseline" flexWrap="wrap" gap={.8}>
            <Typography variant="body2" color="text.secondary">Projected savings so far {money(cumulative)}</Typography>
            {step.goals.length>0&&<Box component="details" sx={{m:0,fontSize:'.875rem'}}>
              <Box component="summary" sx={{cursor:'pointer'}}>Goal allocations</Box>
              {step.goals.map(goal=><Typography key={goal.id} variant="body2">
                {money(goal.amount)} toward {goal.title}
              </Typography>)}
            </Box>}
          </Stack>
        </>}
      </Stack>
    </Paper>
  </Box>
}

function SelectedRoadmap({strategy,savingsPercent}:{strategy:RoadmapStrategy;savingsPercent:number}){
  const [data,setData]=useState<RoadmapData|null>(null)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  const [answer,setAnswer]=useState('')
  const [aiError,setAiError]=useState('')
  const [busy,setBusy]=useState(false)
  const [saving,setSaving]=useState(false)
  const [saveMessage,setSaveMessage]=useState('')
  const [saveError,setSaveError]=useState('')
  const {aiCapabilities}=useAppData()
  const canAsk=(aiCapabilities?.providers||[]).some((item:{ai_insights:boolean})=>item.ai_insights)

  useEffect(()=>{
    let active=true
    setError('')
    api.roadmap(strategy,savingsPercent).then(result=>{
      if(active)setData(result)
    }).catch(e=>{
      if(active)setError(e instanceof Error?e.message:'Could not load your roadmap.')
    })
    return ()=>{active=false}
  },[strategy,savingsPercent,revision])

  async function explain(){
    setBusy(true)
    setAiError('')
    try{
      const result=await api.explainRoadmap(strategy,savingsPercent)
      setAnswer(result.answer)
    }catch(e){
      setAiError(e instanceof Error?e.message:'Could not explain your plan.')
    }finally{
      setBusy(false)
    }
  }

  function refresh(){
    setAnswer('')
    setRevision(value=>value+1)
  }

  async function savePlan(){
    setSaving(true)
    setSaveError('')
    setSaveMessage('')
    try{
      await api.saveRoadmap(strategy,savingsPercent)
      setSaveMessage('Future monthly targets saved.')
      refresh()
    }catch(e){
      setSaveError(e instanceof Error?e.message:'Could not save your plan.')
    }finally{
      setSaving(false)
    }
  }

  if(error)return <Alert severity="error" action={<Button onClick={()=>setRevision(value=>value+1)}>Retry</Button>}>{error}</Alert>
  if(!data)return <Skeleton variant="rounded" height={250}/>
  const savingsTotals=data.steps.reduce<number[]>((totals,step,index)=>{
    totals.push((totals[index-1]||0)+('savings' in step?step.savings:0))
    return totals
  },[])

  return <Stack spacing={2.3}>
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(3,minmax(0,1fr))'},gap:1.2}}>
      {[
        ['Average monthly income',data.monthly_income],['Average monthly spending',data.monthly_spending],
        ['Left before minimum payments',data.monthly_capacity],
      ].map(([label,value])=><Paper variant="outlined" sx={{p:1.7}} key={label}>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h2" component="p" color="primary.main">{money(Number(value))}</Typography>
      </Paper>)}
    </Box>
    <Typography variant="body2" color="text.secondary">
      Based on verified and manual transactions from {month(data.baseline[0].month)} through {month(data.baseline[2].month)}. Check that your income and spending are complete. If loan payments are recorded as ordinary expenses, they may also appear in the spending baseline.
    </Typography>
    {data.issues.length>0&&<Alert severity="info">
      <Typography fontWeight={750}>Before you can map out payments</Typography>
      <ul>{data.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>
      <Stack direction="row" flexWrap="wrap" gap={1}>
        <Button component={RouterLink} to="/import">Import statements</Button>
        <Button component={RouterLink} to="/transactions?status=review">Review transactions</Button>
        <Button component={RouterLink} to="/debts">Review debts</Button>
      </Stack>
    </Alert>}
    {data.steps.length>0&&<Box component="section">
      <Typography variant="h2" sx={{mb:.6}}>Monthly milestones</Typography>
      <Typography variant="body2" color="text.secondary" sx={{mb:1.8}}>
        Estimates assume steady income and spending, fixed minimum payments and APR, and no new borrowing, fees, or changes to payment terms.
      </Typography>
      <Box component="ol" sx={{listStyle:'none',p:0,ml:1.8,my:0}}>
        {data.steps.map((step,index)=><Milestone key={step.month} step={step} index={index} cumulative={savingsTotals[index]}/>)}
      </Box>
    </Box>}
    {data.steps.some(step=>!('shortfall' in step))&&<Stack alignItems="flex-start" spacing={1}>
      <Button variant="contained" onClick={savePlan} disabled={saving}>
        {saving?'Saving…':data.tracked_months.length?'Update future targets':'Save targets for check-in'}
      </Button>
      {saveMessage&&<Alert severity="success">{saveMessage}</Alert>}
      {saveError&&<Alert severity="error">{saveError}</Alert>}
    </Stack>}
    <RoadmapTracking data={data} onChanged={refresh}/>
    <Paper variant="outlined" sx={{p:2}}>
      <Stack spacing={1.2}>
        <Typography variant="h2">AI guidance</Typography>
        <Typography color="text.secondary">Get an explanation of the payoff order and suggestions for where to cut spending.</Typography>
        {canAsk?<Button variant="outlined" sx={{alignSelf:'flex-start'}} onClick={explain} disabled={busy}>
          {busy?'Reviewing your roadmap…':'Explain my roadmap'}
        </Button>:<Button component={RouterLink} to="/ai" sx={{alignSelf:'flex-start'}}>Set up AI Insights</Button>}
        <Box aria-live="polite">
          {aiError&&<Alert severity="error">{aiError}</Alert>}
          {answer&&<FinanceResponse text={answer}/>}
        </Box>
      </Stack>
    </Paper>
  </Stack>
}

export default function Roadmap(){
  const [strategy,setStrategy]=useState<RoadmapStrategy>('avalanche')
  const [savingsPercent,setSavingsPercent]=useState(25)
  return <Stack spacing={2.3} sx={{maxWidth:960,mx:'auto'}}>
    <Box>
      <Typography variant="h1">Debt &amp; savings roadmap</Typography>
      <Typography color="text.secondary" sx={{mt:.55}}>Your personal ledger · Six months starting next month</Typography>
    </Box>
    <Paper variant="outlined" sx={{p:2}}>
      <Stack direction={{xs:'column',sm:'row'}} spacing={1.5}>
        <TextField select label="Debt payoff strategy" size="small" fullWidth value={strategy} onChange={e=>setStrategy(e.target.value as RoadmapStrategy)}>
          <MenuItem value="avalanche">Avalanche · highest interest first</MenuItem>
          <MenuItem value="snowball">Snowball · smallest balance first</MenuItem>
        </TextField>
        <TextField select label="Save after minimum payments" size="small" fullWidth value={savingsPercent} onChange={e=>setSavingsPercent(Number(e.target.value))}>
          {[0,10,25,50,75,100].map(value=><MenuItem value={value} key={value}>{value}% of remaining cash</MenuItem>)}
        </TextField>
      </Stack>
    </Paper>
    <SelectedRoadmap key={`${strategy}:${savingsPercent}`} strategy={strategy} savingsPercent={savingsPercent}/>
  </Stack>
}
