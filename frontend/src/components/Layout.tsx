import {useState} from 'react'
import {NavLink,Outlet,useLocation,useNavigate} from 'react-router-dom'
import {
  Avatar,
  Box,
  BottomNavigation,
  BottomNavigationAction,
  Divider,
  Collapse,
  Button,
  Drawer,
  FormControl,
  IconButton,
  MenuItem,
  Select,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import MenuRoundedIcon from '@mui/icons-material/MenuRounded'
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded'
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded'
import AccountBalanceRoundedIcon from '@mui/icons-material/AccountBalanceRounded'
import RouteRoundedIcon from '@mui/icons-material/RouteRounded'
import ShowChartRoundedIcon from '@mui/icons-material/ShowChartRounded'
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded'
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import PersonRoundedIcon from '@mui/icons-material/PersonRounded'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import PhoneIphoneRoundedIcon from '@mui/icons-material/PhoneIphoneRounded'
import {PeriodProvider,usePeriod} from '../period'
import {FamilyProvider,useFamily} from '../family'
import {api} from '../api/client'
import {useAppData} from '../appData'
import {claySx,useUI} from '../ui'

const drawerWidth=256

const nav=[
  {to:'/',label:'Overview',icon:<DashboardRoundedIcon/>},
  {to:'/transactions',label:'Transactions',icon:<ReceiptLongRoundedIcon/>},
  {to:'/debts',label:'Debts',icon:<AccountBalanceRoundedIcon/>},
  {to:'/roadmap',label:'Roadmap',icon:<RouteRoundedIcon/>},
  {to:'/investments',label:'Investments',icon:<ShowChartRoundedIcon/>},
  {to:'/import',label:'Import & Review',icon:<UploadFileRoundedIcon/>},
  {to:'/ai',label:'AI Insights',icon:<AutoAwesomeRoundedIcon/>},
  {to:'/profile',label:'Profile & Settings',icon:<PersonRoundedIcon/>},
]

const mobileNav=[
  {to:'/',label:'Overview',icon:<DashboardRoundedIcon/>},
  {to:'/transactions',label:'Transactions',icon:<ReceiptLongRoundedIcon/>},
  {to:'/roadmap',label:'Goals',icon:<RouteRoundedIcon/>},
  {to:'/profile',label:'Profile',icon:<PersonRoundedIcon/>},
]

function Shell(){
  const {period,setPeriodKey,options}=usePeriod()
  const {scopeKey,setScopeKey,linkedUsers,scopeLabel}=useFamily()
  const {resolvedMode}=useUI()
  const {auth}=useAppData()
  const [mobileOpen,setMobileOpen]=useState(false)
  const [advancedOpen,setAdvancedOpen]=useState(false)
  const theme=useTheme()
  const desktop=useMediaQuery(theme.breakpoints.up('md'))
  const location=useLocation()
  const navigate=useNavigate()
  const isOverview=location.pathname==='/'
  const isRoadmap=location.pathname==='/roadmap'


  const profileName=auth?.name||'User'
  const profileHandle=auth?.handle||''

  async function signOut(){
    try{await api.logout()}finally{window.location.replace('/')}
  }

  const drawer=<Box sx={{
    height:'100%',
    display:'flex',
    flexDirection:'column',
    overflowY:'auto',
    px:'calc(14px + var(--safe-area-left))',
    pr:'calc(14px + var(--safe-area-right))',
    pt:'calc(14px + var(--safe-area-top))',
    pb:'calc(14px + var(--safe-area-bottom))',
    bgcolor:'background.default',
  }}>
    <Box sx={{...claySx(resolvedMode),p:1.6,mb:2}}>
      <Stack direction="row" alignItems="center" spacing={1.2}>
        <Avatar sx={{width:40,height:40,bgcolor:'primary.main',color:resolvedMode==='dark'?'#063426':'#fff',fontWeight:800}}>₹</Avatar>
        <Box sx={{minWidth:0}}>
          <Typography sx={{fontWeight:800,letterSpacing:'.08em'}}>LEDGER</Typography>
          <Typography variant="caption" color="text.secondary">Personal finance</Typography>
        </Box>
      </Stack>
    </Box>

    <Stack spacing={0.5}>
      {nav.filter(item=>['/','/transactions','/roadmap'].includes(item.to)).map(item=><Box
        key={item.to}
        component={NavLink}
        to={item.to}
        onClick={()=>setMobileOpen(false)}
        sx={{
          display:'flex',
          alignItems:'center',
          gap:1.2,
          px:1.25,
          py:1.05,
          borderRadius:2,
          color:location.pathname===item.to?'primary.main':'text.secondary',
          bgcolor:location.pathname===item.to?'action.selected':'transparent',
          textDecoration:'none',
          fontWeight:700,
          transition:'all .18s ease',
          '&:hover':{bgcolor:'action.hover',color:'text.primary'},
          '& svg':{fontSize:20}
        }}
      >
        {item.icon}<span>{item.label}</span>
      </Box>)}
    </Stack>
    <Button onClick={()=>setAdvancedOpen(value=>!value)} aria-expanded={advancedOpen} sx={{justifyContent:'flex-start',mt:1}}> {advancedOpen?'Hide more tools':'More tools'} </Button>
    <Collapse in={advancedOpen}>
      <Stack spacing={.5}>
        {nav.filter(item=>!['/','/transactions','/roadmap'].includes(item.to)).map(item=>
          <Button key={item.to} component={NavLink} to={item.to} startIcon={item.icon} onClick={()=>setMobileOpen(false)}
            sx={{justifyContent:'flex-start',color:location.pathname===item.to?'primary.main':'text.secondary',textTransform:'none',minHeight:44}}>
            {item.label}
          </Button>)}
      </Stack>
    </Collapse>
    <Box sx={{flex:1}}/>
    <Divider sx={{my:1.75}}/>

    <Stack direction="row" alignItems="center" spacing={1.1} sx={{minWidth:0}}>
      <Box sx={{minWidth:0,flex:1}}>
        <Typography sx={{fontWeight:700}} noWrap>{profileName}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap>{profileHandle||'Private ledger'}</Typography>
      </Box>
      <IconButton size="small" onClick={signOut} aria-label="Sign out">
        <LogoutRoundedIcon fontSize="small"/>
      </IconButton>
    </Stack>
  </Box>

  return <Box sx={{minHeight:'100dvh',bgcolor:'background.default'}}>
    {desktop?<Drawer
      variant="permanent"
      sx={{
        width:drawerWidth,
        flexShrink:0,
        '& .MuiDrawer-paper':{
          width:drawerWidth,
          borderRight:'1px solid',
          borderColor:'divider',
          bgcolor:'background.default',
        }
      }}
    >{drawer}</Drawer>:<Drawer
      variant="temporary"
      open={mobileOpen}
      onClose={()=>setMobileOpen(false)}
      ModalProps={{keepMounted:true}}
      sx={{
        '& .MuiDrawer-paper':{
          width:drawerWidth,
          maxWidth:'86vw',
          borderRight:'1px solid',
          borderColor:'divider',
          bgcolor:'background.default',
        }
      }}
    >{drawer}</Drawer>}

    <Box sx={{ml:{md:`${drawerWidth}px`},minWidth:0}}>
      <Box
        component="header"
        sx={{
          position:'sticky',
          top:0,
          zIndex:20,
          pl:{
            xs:'calc(10px + var(--safe-area-left))',
            sm:'calc(16px + var(--safe-area-left))',
            lg:'calc(24px + var(--safe-area-left))',
          },
          pr:{
            xs:'calc(10px + var(--safe-area-right))',
            sm:'calc(16px + var(--safe-area-right))',
            lg:'calc(24px + var(--safe-area-right))',
          },
          pt:{
            xs:'calc(8px + var(--safe-area-top))',
            sm:'calc(10px + var(--safe-area-top))',
          },
          pb:{xs:1,sm:1.25},
          bgcolor:resolvedMode==='dark'?'rgba(11,14,18,.92)':'rgba(239,243,241,.92)',
          backdropFilter:'blur(16px)',
          borderBottom:'1px solid',
          borderColor:'divider',
        }}
      >
        {!desktop&&<Stack direction="row" alignItems="center" justifyContent="space-between" sx={{mb:1}}>
          <Box sx={{minWidth:0}}>
            <Typography sx={{fontWeight:800,lineHeight:1.1}}>Ledger</Typography>
            <Typography variant="caption" color="text.secondary">{scopeLabel}</Typography>
          </Box>
          <Stack direction="row" spacing={0.5}>
            <IconButton
              aria-label="iPhone Shortcuts"
              onClick={()=>navigate('/profile?tab=shortcuts')}
              sx={{width:40,height:40}}
            >
              <PhoneIphoneRoundedIcon/>
            </IconButton>
            <IconButton
              edge="end"
              aria-label="Open navigation"
              onClick={()=>setMobileOpen(true)}
              sx={{width:40,height:40}}
            >
              <MenuRoundedIcon/>
            </IconButton>
          </Stack>
        </Stack>}

        {!isRoadmap&&<Stack
          direction={{xs:'column',md:'row'}}
          spacing={1}
          alignItems={{md:'center'}}
          justifyContent="space-between"
        >
          {isOverview&&<Typography variant="h1" sx={{fontSize:{xs:'1.65rem',sm:'2rem'}}}>Daily ledger</Typography>}
          <Box sx={{
            display:'grid',
            gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',sm:'160px 210px'},
            gap:1,
            minWidth:0,
          }}>
            <FormControl size="small" fullWidth>
              <Select
                value={period.key}
                onChange={e=>setPeriodKey(e.target.value as typeof period.key)}
                aria-label="Select period"
                sx={{'& .MuiSelect-select':{py:1,fontSize:{xs:13,sm:14}}}}
              >
                {options.map(o=><MenuItem key={o.key} value={o.key}>{o.key==='current'&&isOverview?new Date(o.from+'T12:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'}):o.label}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <Select
                value={scopeKey}
                onChange={e=>setScopeKey(String(e.target.value))}
                aria-label="Select family scope"
                sx={{'& .MuiSelect-select':{py:1,fontSize:{xs:13,sm:14}}}}
              >
                <MenuItem value="self">Self</MenuItem>
                <MenuItem value="family">Family</MenuItem>
                <MenuItem value="all">Self + Family</MenuItem>
                {linkedUsers.map(user=><MenuItem key={user.id} value={`user:${user.id}`}>{user.name} · {user.handle}</MenuItem>)}
              </Select>
            </FormControl>
          </Box>

          {!isOverview&&<Typography
            variant="caption"
            color="text.secondary"
            sx={{textAlign:{xs:'left',md:'right'},lineHeight:1.35}}
          >
            {period.rangeLabel}
          </Typography>}
        </Stack>}
      </Box>

      <Box component="main" sx={{
        width:'100%',
        maxWidth:1440,
        mx:'auto',
        pt:{xs:1.25,sm:2,lg:3},
        pl:{
          xs:'calc(10px + var(--safe-area-left))',
          sm:'calc(16px + var(--safe-area-left))',
          lg:'calc(24px + var(--safe-area-left))',
        },
        pr:{
          xs:'calc(10px + var(--safe-area-right))',
          sm:'calc(16px + var(--safe-area-right))',
          lg:'calc(24px + var(--safe-area-right))',
        },
        pb:{
          xs:'calc(78px + var(--safe-area-bottom))',
          md:'calc(24px + var(--safe-area-bottom))',
        },
      }}>
        <Outlet/>
      </Box>
    </Box>
    {!desktop&&<BottomNavigation
      component="nav" aria-label="Main navigation" showLabels
      value={mobileNav.some(item=>item.to===location.pathname)?location.pathname:false}
      sx={{
        position:'fixed',bottom:0,left:0,right:0,zIndex:20,
        height:'calc(58px + var(--safe-area-bottom, 0px))',
        pb:'var(--safe-area-bottom, 0px)',pl:'var(--safe-area-left, 0px)',pr:'var(--safe-area-right, 0px)',
        borderTop:1,borderColor:'divider',bgcolor:'background.paper',
        '& .MuiBottomNavigationAction-root':{minWidth:0,maxWidth:120,px:.5},
        '& .MuiBottomNavigationAction-label':{fontSize:'.72rem'},
      }}
    >
      {mobileNav.map(item=><BottomNavigationAction key={item.to} component={NavLink} end
        to={item.to==='/import'?'/import?tab=reconciliation':item.to} value={item.to} label={item.label} icon={item.icon}/>)}
    </BottomNavigation>}
  </Box>
}

export default function Layout(){
  return <FamilyProvider><PeriodProvider><Shell/></PeriodProvider></FamilyProvider>
}
