export type UserRef={id:number;name:string;handle:string}

export type Tx={
  id:number
  txn_at:string
  amount:number
  direction:'debit'|'credit'
  txn_type:string
  merchant?:string
  description?:string
  payment_method?:string
  verification_status:string
  excluded:boolean
  account_id?:number|null
  account:string
  institution?:string
  category:string
  category_source?:string|null
  can_undo_category:boolean
  user?:UserRef|null
  sources:{type:string;name:string}[]
}

export type TransactionPage={
  items:Tx[]
  page:number
  page_size:number
  total:number
  pages:number
}

export type Summary={
  opening_balance:number
  new_income:number
  income:number
  spent:number
  available:number
  liquid_balance:number
  balance_configured:boolean
  bank_balance?:number|null
  cash_balance?:number|null
  balance_as_of?:string|null
  investment_value:number
  debt_outstanding:number
  debt_count:number
  net_worth:number
  verified:number
  total:number
  needs_review:number
  monthly_spending:{
    label:string
    total:number
    liquid:number
    credit_card:number
    top_category?:string|null
    top_category_amount:number
    previous_month_total:number
    change_amount:number
    change_percent?:number|null
  }
  categories:{name:string;amount:number}[]
  cashflow:{label:string;opening_balance:number;new_income:number;income:number;spent:number}[]
  family_spending:{id:number;handle:string;name:string;amount:number}[]
}

export type DebtPayment={
  id:number
  amount:number
  paid_at:string
  note?:string|null
}

export type Debt={
  id:number
  user_id?:number
  lender:string
  debt_type:string
  principal:number
  outstanding_balance:number
  interest_rate?:number|null
  emi_amount?:number|null
  start_date?:string|null
  end_date?:string|null
  next_due_date?:string|null
  status:'active'|'closed'|'paused'
  notes?:string|null
  source_type:string
  source_file_name?:string|null
  created_at?:string|null
  payments:DebtPayment[]
}

export type DebtList={
  items:Debt[]
  total_outstanding:number
  loan_outstanding:number
  credit_card_outstanding:number
  monthly_emi:number
  monthly_loan_emi:number
  monthly_card_minimum_due:number
  active_count:number
}


export type InvestmentHolding={
  id:number
  user_id?:number
  platform:string
  asset_type:string
  symbol:string
  name?:string|null
  isin?:string|null
  quantity:number
  average_price?:number|null
  invested_amount:number
  current_price?:number|null
  current_value?:number|null
  pnl?:number|null
  as_of_date?:string|null
  source_type:string
  source_file_name?:string|null
}

export type InvestmentList={
  items:InvestmentHolding[]
  invested_amount:number
  current_value:number
  pnl:number
  count:number
}


export type OverviewData={
  from:string|null
  through:string
  opening_balance?:number|null
  income:number
  spent:number
  balance:{available:number;snapshot_date:string;bank:number;cash:number}|null
  transaction_count:number
  pending_transactions:number
  pending_statement_rows:number
  categories:{name:string;amount:number}[]
  reviews:{id:number;kind:'transaction'|'duplicate'|'statement';label:string;date:string;amount:number}[]
}

export type LedgerClarification={transaction_id:number;amount:number;date:string}
export type LedgerClarificationChoice='transfer'|'expense'|'unsure'

export type RoadmapStrategy='avalanche'|'snowball'
export type RoadmapStep={
  month:string
  minimums:number
} & ({
  shortfall:number
} | {
  extra_debt:number
  savings:number
  remaining_debt:number
  targets:{lender:string;amount:number;cleared:boolean}[]
  goals:{id:number;title:string;amount:number}[]
})
export type RoadmapData={
  monthly_income:number
  monthly_spending:number
  monthly_capacity:number
  baseline:{month:string;income:number;spent:number}[]
  debt_count:number
  goals:RoadmapGoal[]
  tracked_months:RoadmapMonth[]
  debts:{id:number;lender:string;outstanding:number}[]
  issues:string[]
  steps:RoadmapStep[]
}

export type RoadmapGoalInput={
  kind:'savings'|'debt'
  title:string
  reason:string
  target:number
  due_date:string
  priority:number
  debt_id?:number
}
export type RoadmapGoal=RoadmapGoalInput&{id:number;actual:number;projected_by_deadline:number}
export type RoadmapMonth={
  month:string
  status:'Upcoming'|'In progress'|'Check-in due'|'Shortfall'|'Complete'
  debt_target:number
  savings_target:number
  debt_paid:number
  saved:number
  debt_shortfall:number
  savings_shortfall:number
}
export type RoadmapSavingsOptions={
  transfers:{id:number;goal_id:number|null;amount:number;date:string;label:string}[]
  manual:{goal_id:number;amount:number}[]
}
