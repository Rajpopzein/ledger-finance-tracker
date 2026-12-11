import {Box,Button,Paper,Stack,Typography} from '@mui/material'
import ArrowOutwardRoundedIcon from '@mui/icons-material/ArrowOutwardRounded'
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import {Link as RouterLink,useNavigate} from 'react-router-dom'
import {useFamily} from '../family'
import {useAppData} from '../appData'
import {claySx,useUI} from '../ui'
import type {Summary} from '../types'

const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0})

type Suggestion={
  title:string
  reason:string
  label:string
  action:{to:string}|{onClick:()=>void}
}

export default function FinanceBriefing({summary:s,onSetBalance}:{
  summary:Summary
  onSetBalance:()=>void
}){
  const navigate=useNavigate()
  const {resolvedMode}=useUI()
  const {familyScope,familyUserId,linkedUsers}=useFamily()
  const {aiCapabilities}=useAppData()
  const ownLedger=familyScope==='self'&&!familyUserId
  const aiScopeAllowed=ownLedger||linkedUsers.some(user=>user.id===familyUserId&&user.shared_with_me.ai_insights)
  const canAsk=aiScopeAllowed&&(aiCapabilities?.providers||[]).some(
    (provider:{ai_insights:boolean;own:boolean;user_id:number})=>
      provider.ai_insights&&(!familyUserId||provider.own||provider.user_id===familyUserId),
  )
  const surplus=s.new_income-s.spent
  const topCategory=s.categories.reduce<Summary['categories'][number]|undefined>(
    (top,category)=>!top||category.amount>top.amount?category:top,undefined,
  )
  const suggestions:Suggestion[]=[]

  if(s.needs_review>0){
    suggestions.push({
      title:ownLedger?'Review flagged transactions':'See flagged transactions',
      reason:`${s.needs_review} of ${s.total} ledger items in this view need review.`,
      label:'Open review queue',
      action:{to:'/transactions?status=review'},
    })
  }
  if(s.total===0&&ownLedger){
    suggestions.push({
      title:'Bring your ledger up to date',
      reason:'This period has no recorded transactions. Import a statement to see where your money went.',
      label:'Import a statement',
      action:{to:'/import'},
    })
  }
  if(ownLedger&&!s.balance_configured){
    suggestions.push({
      title:'Set your starting balance',
      reason:'Add your current bank and cash balances so Ledger can track the money you have available.',
      label:'Set balance',
      action:{onClick:onSetBalance},
    })
  }
  if(s.spent>0&&topCategory){
    const overspent=surplus<0&&s.new_income>0
    suggestions.push({
      title:overspent?'Look for ways to reduce spending':'Understand your largest spending category',
      reason:overspent
        ? `Recorded spending exceeded new income by ${money.format(-surplus)} in this period.`
        : `${topCategory.name} accounts for ${money.format(topCategory.amount)} of spending in this period.`,
      label:canAsk?'Explore with AI':'View transactions',
      action:canAsk?{onClick:()=>{
        sessionStorage.setItem('ledger_ai_prompt',overspent
          ? 'Why did spending exceed new income in this period? Identify the largest drivers and suggest practical ways to reduce spending.'
          : 'What drove spending in my largest category this period? Suggest practical ways to reduce it.')
        navigate('/ai')
      }}:{to:'/transactions'},
    })
  }
  if(s.debt_count>0){
    suggestions.push({
      title:'Check upcoming debt payments',
      reason:`Open debts total ${money.format(s.debt_outstanding)} in the current snapshot.`,
      label:'View debts',
      action:{to:'/debts'},
    })
  }

  const metrics=[
    {label:'Income less spending',value:s.total?money.format(surplus):'—',detail:'New income minus spending'},
    {label:'Largest spending category',value:topCategory?.name||'—',detail:topCategory?money.format(topCategory.amount):'No category spending'},
    {label:'Needs review',value:s.total?String(s.needs_review):'—',detail:s.total?`Of ${s.total} ledger items`:'No ledger items in this period'},
  ]

  return <Paper component="section" aria-labelledby="finance-briefing" sx={{
    ...claySx(resolvedMode),p:{xs:1.75,sm:2.75},
    backgroundImage:resolvedMode==='dark'
      ? 'radial-gradient(ellipse at top right, rgba(120,230,182,.14), transparent 55%)'
      : 'radial-gradient(ellipse at top right, rgba(23,139,101,.12), transparent 55%)',
  }}>
    <Stack direction="row" spacing={1} alignItems="center" sx={{mb:1.6}}>
      <AutoAwesomeRoundedIcon color="primary" aria-hidden/>
      <Typography variant="h2" id="finance-briefing">Your finance briefing</Typography>
    </Stack>
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(3,minmax(0,1fr))'},gap:1}}>
      {metrics.map(metric=><Box key={metric.label} sx={{p:1.4,border:1,borderColor:'divider',borderRadius:2,minWidth:0}}>
        <Typography variant="body2" color="text.secondary">{metric.label}</Typography>
        <Typography fontWeight={800} sx={{fontSize:'1.35rem',overflowWrap:'anywhere'}}>{metric.value}</Typography>
        <Typography variant="caption" color="text.secondary">{metric.detail}</Typography>
      </Box>)}
    </Box>
    <Typography variant="h3" sx={{mt:2.4,mb:.5,fontSize:'1rem',fontWeight:800}}>Suggested next steps</Typography>
    {suggestions.length===0&&<Typography variant="body2" color="text.secondary">
      No actions suggested for this view.
    </Typography>}
    <Stack divider={<Box sx={{borderTop:1,borderColor:'divider'}}/>}>
      {suggestions.slice(0,3).map(({title,reason,label,action})=><Stack
        key={title} direction={{xs:'column',sm:'row'}} justifyContent="space-between"
        alignItems={{xs:'flex-start',sm:'center'}} spacing={.75} sx={{py:1.1}}
      >
        <Box>
          <Typography variant="body2" fontWeight={800}>{title}</Typography>
          <Typography variant="body2" color="text.secondary">{reason}</Typography>
        </Box>
        {'to' in action
          ? <Button component={RouterLink} to={action.to} endIcon={<ArrowOutwardRoundedIcon/>} sx={{flexShrink:0}}>{label}</Button>
          : <Button onClick={action.onClick} endIcon={<ArrowOutwardRoundedIcon/>} sx={{flexShrink:0}}>{label}</Button>}
      </Stack>)}
    </Stack>
  </Paper>
}
