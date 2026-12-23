import {useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import {Accordion,AccordionDetails,AccordionSummary,Alert,Box,Button,LinearProgress,Paper,Skeleton,Stack,Typography} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import {Link as RouterLink} from 'react-router-dom'
import {api} from '../api/client'
import AskLedger from '../components/AskLedger'
import QuickCash from '../components/QuickCash'
import {useFamily} from '../family'
import {usePeriod} from '../period'
import type {OverviewData} from '../types'
import OverviewDetails,{BalanceDialog} from './OverviewDetails'

const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2})
const shortDate=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'UTC'})
const formatDate=(value:string)=>shortDate.format(new Date(value))

function Metric({label,value,detail,action}:{label:string;value:string;detail:string;action?:ReactNode}){
  return <Paper variant="outlined" sx={{p:{xs:1.5,sm:2.5},minWidth:0}}>
    <Typography variant="body2" fontWeight={750}>{label}</Typography>
    <Typography color="primary.main" fontWeight={850} sx={{fontSize:{xs:'1.35rem',sm:'2rem'},overflowWrap:'anywhere',my:.45}}>{value}</Typography>
    <Typography variant="body2" color="text.secondary">{detail}</Typography>
    {action}
  </Paper>
}

function Attention({data,ownLedger}:{data:OverviewData;ownLedger:boolean}){
  return <Paper component="section" variant="outlined" sx={{p:{xs:2,sm:2.5},gridArea:'attention',minWidth:0}}>
    <Typography variant="h2" sx={{mb:1}}>Needs your attention</Typography>
    {data.reviews.length===0&&<Stack alignItems="flex-start" spacing={1}>
      <Typography color="text.secondary">{data.transaction_count?'No items need review in this period.':'No ledger activity in this period.'}</Typography>
      {!data.transaction_count&&ownLedger&&<Button component={RouterLink} to="/import" variant="outlined">Import a statement</Button>}
    </Stack>}
    {data.reviews.map(item=>{
      const transaction=item.kind==='transaction'
      const to=transaction?`/transactions?status=review&id=${item.id}`:`/import?tab=reconciliation&item=${item.id}`
      return <Box key={item.kind+item.id} sx={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto',alignItems:'center',gap:1,py:1.35,borderTop:1,borderColor:'divider'}}>
        <Box sx={{minWidth:0,overflowWrap:'anywhere'}}>
          <Typography fontWeight={750}>{transaction?item.label:item.kind==='duplicate'?'Check possible duplicate':'Review unmatched statement row'}</Typography>
          <Typography variant="body2" color="text.secondary">
            {money.format(item.amount)} · {formatDate(item.date)}{!transaction&&` · ${item.label}`}
          </Typography>
        </Box>
        <Button component={RouterLink} to={to} variant="outlined" sx={{minHeight:44}}>
          {item.kind==='duplicate'?'Compare':!ownLedger?'View':'Review'}
        </Button>
      </Box>
    })}
    <Stack direction="row" flexWrap="wrap" gap={1}>
      {data.pending_transactions>data.reviews.filter(item=>item.kind==='transaction').length&&
        <Button component={RouterLink} to="/transactions?status=review">All flagged transactions</Button>}
      {data.pending_statement_rows>data.reviews.filter(item=>item.kind!=='transaction').length&&
        <Button component={RouterLink} to="/import?tab=reconciliation">All statement rows</Button>}
    </Stack>
  </Paper>
}

function Spending({data}:{data:OverviewData}){
  return <Paper component="section" variant="outlined" sx={{p:{xs:2,sm:2.5},minWidth:0}}>
    <Typography variant="h2" sx={{mb:1.3}}>Spending breakdown</Typography>
    {!data.categories.length&&<Typography color="text.secondary">No confirmed spending in this period.</Typography>}
    <Stack spacing={1.2}>
      {data.categories.slice(0,5).map(({name,amount})=><Box key={name}>
        <Stack direction="row" justifyContent="space-between" spacing={1} sx={{mb:.6}}>
          <Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{name}</Typography>
          <Typography variant="body2" fontWeight={750}>{money.format(amount)}</Typography>
        </Stack>
        <LinearProgress aria-label={name} variant="determinate" value={data.spent>0?Math.max(0,Math.min(100,amount/data.spent*100)):0} sx={{height:7,borderRadius:4}}/>
      </Box>)}
    </Stack>
  </Paper>
}

function SelectedOverview(){
  const {period}=usePeriod()
  const {familyScope,familyUserId}=useFamily()
  const ownLedger=familyScope==='self'&&!familyUserId
  const [data,setData]=useState<OverviewData|null>(null)
  const [today,setToday]=useState<OverviewData|null>(null)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  const [balanceOpen,setBalanceOpen]=useState(false)
  const [cashOpen,setCashOpen]=useState(false)
  const refresh=()=>setRevision(value=>value+1)

  useEffect(()=>{
    let active=true
    setError('')
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
    api.overview(day,day,familyScope,familyUserId).then(result=>{if(active)setToday(result)}).catch(()=>{if(active)setToday(null)})
    api.overview(period.from,period.to,familyScope,familyUserId).then(result=>{
      if(active)setData(result)
    }).catch(e=>{
      if(active)setError(e instanceof Error?e.message:'Could not load your overview.')
    })
    return()=>{active=false}
  },[period.from,period.to,familyScope,familyUserId,revision])

  return <Stack spacing={{xs:1.6,sm:2.3}}>
    {ownLedger&&<Paper variant="outlined" sx={{p:{xs:2,sm:2.5}}}>
      <Stack direction={{xs:'column',sm:'row'}} alignItems={{sm:'center'}} justifyContent="space-between" spacing={1.5}>
        <Box>
          <Typography variant="body2" color="text.secondary">Today's spending</Typography>
          <Typography sx={{fontSize:'2rem',fontWeight:850}}>{today?money.format(today.spent):'—'}</Typography>
        </Box>
        <Button variant="contained" size="large" startIcon={<AddRoundedIcon/>} onClick={()=>setCashOpen(true)} sx={{minHeight:52}}>Add expense or income</Button>
      </Stack>
    </Paper>}
    {error&&<Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>{error}</Alert>}
    {!data&&!error&&<Skeleton variant="rounded" height={160}/>}
    {data&&<>
      <Box sx={{display:'grid',gap:1.3,gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',md:'repeat(3,minmax(0,1fr))'}}}>
        <Metric label={period.key==='current'?'Income this month':'Income in period'} value={money.format(data.income)} detail="Confirmed income"/>
        <Metric label={period.key==='current'?'Spent this month':'Spent in period'} value={money.format(data.spent)} detail="Confirmed spending"/>
        <Metric label="Income minus spending" value={money.format(data.income-data.spent)} detail="Net for selected period"/>
        {ownLedger&&<Metric label="Cash available now" value={data.balance?money.format(data.balance.available):'—'}
          detail={data.balance?'Actual recorded bank and cash balance':'Set your bank and cash balance'}
          action={<Button size="small" onClick={()=>setBalanceOpen(true)}>{data.balance?'Update balance':'Set balance'}</Button>}/>}
      </Box>
      <Spending data={data}/>
      <Button component={RouterLink} to="/transactions" variant="outlined" sx={{minHeight:44}}>View or edit transactions</Button>
      {!!(data.pending_transactions+data.pending_statement_rows)&&<Accordion variant="outlined">
        <AccordionSummary expandIcon={<ExpandMoreRoundedIcon/>}><Typography>{data.pending_transactions+data.pending_statement_rows} items need review</Typography></AccordionSummary>
        <AccordionDetails><Attention data={data} ownLedger={ownLedger}/></AccordionDetails>
      </Accordion>}
      <Accordion slotProps={{transition:{unmountOnExit:true}}} variant="outlined">
        <AccordionSummary expandIcon={<ExpandMoreRoundedIcon/>}><Typography>Ask Ledger (AI)</Typography></AccordionSummary>
        <AccordionDetails><AskLedger/></AccordionDetails>
      </Accordion>
      {ownLedger&&<BalanceDialog open={balanceOpen} onClose={()=>setBalanceOpen(false)} onSaved={refresh}
        summary={{bank_balance:data.balance?.bank,cash_balance:data.balance?.cash}}/>}
    </>}
    <QuickCash open={cashOpen} onClose={()=>setCashOpen(false)} onSaved={refresh}/>
    <Button component={RouterLink} to="/roadmap" variant="outlined">Debt &amp; savings goals</Button>
    <Accordion slotProps={{transition:{unmountOnExit:true}}} variant="outlined">
      <AccordionSummary expandIcon={<ExpandMoreRoundedIcon/>}><Typography fontWeight={750}>Detailed dashboard</Typography></AccordionSummary>
      <AccordionDetails><OverviewDetails onChanged={refresh}/></AccordionDetails>
    </Accordion>
  </Stack>
}

export default function Overview(){
  const {period}=usePeriod()
  const {scopeKey}=useFamily()
  return <SelectedOverview key={`${period.key}:${scopeKey}`}/>
}
