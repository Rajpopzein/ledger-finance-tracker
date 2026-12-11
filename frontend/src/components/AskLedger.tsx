import {useState} from 'react'
import {Alert,Box,Button,Paper,Stack,TextField,Typography} from '@mui/material'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import {Link as RouterLink} from 'react-router-dom'
import {api} from '../api/client'
import {useAppData} from '../appData'
import {useFamily} from '../family'
import {usePeriod} from '../period'
import type {LedgerClarification,LedgerClarificationChoice} from '../types'
import FinanceResponse from './FinanceResponse'

const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2})
const choices:{value:LedgerClarificationChoice;label:string}[]=[
  {value:'transfer',label:'Between my accounts'},
  {value:'expense',label:'It was an expense'},
  {value:'unsure',label:'I’m not sure'},
]

export default function AskLedger(){
  const {period}=usePeriod()
  const {familyScope,familyUserId,linkedUsers}=useFamily()
  const {aiCapabilities,loading:settingsLoading}=useAppData()
  const [draft,setDraft]=useState('')
  const [question,setQuestion]=useState('')
  const [clarification,setClarification]=useState<LedgerClarification|null>(null)
  const [selectedChoice,setSelectedChoice]=useState('')
  const [answer,setAnswer]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const scopeAllowed=familyScope==='self'||linkedUsers.some(user=>user.id===familyUserId&&user.shared_with_me.ai_insights)
  const provider=(aiCapabilities?.providers||[]).find((item:{ai_insights:boolean;own:boolean;user_id:number})=>
    item.ai_insights&&(!familyUserId||item.own||item.user_id===familyUserId),
  )

  async function ask(value:string,choice?:LedgerClarificationChoice){
    const text=value.trim()
    if(busy||!scopeAllowed||!provider||text.length<2)return
    setQuestion(text)
    setError('')
    setAnswer('')
    setBusy(true)
    if(!choice){
      setClarification(null)
      setSelectedChoice('')
      setDraft('')
    }
    try{
      const result=await api.askLedger(text,period.from,period.to,familyScope,familyUserId,
        choice&&clarification?{choice,transaction_id:clarification.transaction_id}:undefined,provider.user_id)
      if(result.clarification){
        setClarification(result.clarification)
      }else{
        setAnswer(result.answer)
        setSelectedChoice(choices.find(option=>option.value===choice)?.label||'')
        setClarification(null)
      }
    }catch(e){
      setError(e instanceof Error?e.message:'Could not get an answer from Ledger.')
      if(!choice)setDraft(text)
    }finally{
      setBusy(false)
    }
  }

  return <Paper component="section" variant="outlined" sx={{p:{xs:2,sm:2.5},minWidth:0}}>
    <Stack spacing={1.5}>
      <Typography variant="h2">Ask Ledger</Typography>
      {!scopeAllowed?<Typography color="text.secondary">Select Self or a family member who shares AI Insights to ask about their ledger.</Typography>
        :settingsLoading&&!provider?<Typography color="text.secondary">Checking AI settings…</Typography>
        :!provider?<Box>
          <Typography color="text.secondary">Connect an AI provider to ask questions about the selected ledger.</Typography>
          <Button component={RouterLink} to="/ai">Open AI Insights</Button>
        </Box>:<>
          {!question&&<Button variant="outlined" onClick={()=>ask('How does my spending compare with last month?')} sx={{alignSelf:'flex-start'}}>
            Compare my spending
          </Button>}
          {question&&<Typography sx={{alignSelf:'flex-end',bgcolor:'action.selected',p:1.2,borderRadius:2,maxWidth:'90%',overflowWrap:'anywhere'}}>{question}</Typography>}
          {clarification&&<Box sx={{bgcolor:'action.hover',p:1.4,borderRadius:2}}>
            <Typography>{'How should I treat the unverified '+money.format(clarification.amount)+' debit on '+clarification.date+'?'}</Typography>
            <Typography variant="caption" color="text.secondary">Your choice applies to this answer only.</Typography>
          </Box>}
          {clarification&&<Stack direction={{xs:'column',xl:'row'}} spacing={1}>
            {choices.map(({value,label})=><Button key={value} variant="outlined" disabled={busy} onClick={()=>ask(question,value)}>{label}</Button>)}
          </Stack>}
          {selectedChoice&&<Typography variant="body2" color="text.secondary">{selectedChoice}</Typography>}
          <Box aria-live="polite">
            {busy&&<Typography color="text.secondary">Checking your ledger…</Typography>}
            {error&&<Alert severity="error">{error}</Alert>}
            {answer&&<FinanceResponse text={answer}/>}
          </Box>
          <Box component="form" onSubmit={event=>{event.preventDefault();void ask(draft)}} sx={{display:'flex',gap:1}}>
            <TextField value={draft} onChange={e=>setDraft(e.target.value)} fullWidth size="small"
              inputProps={{'aria-label':'Ask about your ledger',maxLength:500}} placeholder="Ask about your ledger…"/>
            <Button type="submit" variant="contained" aria-label="Send question" disabled={busy||draft.trim().length<2} sx={{minWidth:44,px:1}}><ArrowForwardRoundedIcon/></Button>
          </Box>
          <Typography variant="caption" color="text.secondary">Uses the selected period and ledger.</Typography>
        </>}
    </Stack>
  </Paper>
}
