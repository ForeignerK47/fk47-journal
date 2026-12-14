#property strict
#property version "1.000"
#property description "Optional account-wide position closer. Test on demo first."
#include <Trade/Trade.mqh>
input bool EnableAccountWideClose=false;
input long ExpectedLogin=0;
input string ExpectedServer="";
input string ExpectedCurrency="";
input double ConfirmedProfitTarget=0;
input ulong MaxDeviationPoints=10;
CTrade trade;
string key;
bool pending=false;
ulong retryAt=0;
datetime triggeredDay=0;
bool Matches(){
 return EnableAccountWideClose && ExpectedLogin>0 && ExpectedLogin==AccountInfoInteger(ACCOUNT_LOGIN)
 && ExpectedServer==AccountInfoString(ACCOUNT_SERVER) && ExpectedCurrency==AccountInfoString(ACCOUNT_CURRENCY)
 && ConfirmedProfitTarget>0 && MathIsValidNumber(ConfirmedProfitTarget);
}
int OnInit(){
 key="JL."+IntegerToString(ExpectedLogin)+"."+ExpectedServer+".";
 if(!Matches() || StringLen(key)>50){Print("Confirm account, currency, server, target and account-wide closing.");return INIT_PARAMETERS_INCORRECT;}
 trade.SetAsyncMode(false);
 trade.SetDeviationInPoints(MaxDeviationPoints);
 return EventSetMillisecondTimer(100)?INIT_SUCCEEDED:INIT_FAILED;
}
void OnDeinit(const int reason){
 EventKillTimer();
 GlobalVariableSet(key+"armedAt",0);
}
// Re-read broker deals before testing the target, independent of journal refreshes.
bool CurrentNet(datetime start,datetime now,double &net){
 if(!HistorySelect(start,now+1))return false;
 double total=0;
 int n=HistoryDealsTotal();
 for(int i=0;i<n;i++){
  ulong id=HistoryDealGetTicket(i);
  long kind=0;
  if(id==0 || !HistoryDealGetInteger(id,DEAL_TYPE,kind))return false;
  if(kind!=DEAL_TYPE_BUY && kind!=DEAL_TYPE_SELL)continue;
  double profit,commission,swap,fee;
  if(!HistoryDealGetDouble(id,DEAL_PROFIT,profit) || !HistoryDealGetDouble(id,DEAL_COMMISSION,commission)
    || !HistoryDealGetDouble(id,DEAL_SWAP,swap) || !HistoryDealGetDouble(id,DEAL_FEE,fee))return false;
  total+=profit+commission+swap+fee;
 }
 net=total+AccountInfoDouble(ACCOUNT_PROFIT);
 return MathIsValidNumber(net);
}
void CheckTarget(){
 if(!Matches() || !TerminalInfoInteger(TERMINAL_CONNECTED) || !TerminalInfoInteger(TERMINAL_TRADE_ALLOWED)
 || !MQLInfoInteger(MQL_TRADE_ALLOWED) || !AccountInfoInteger(ACCOUNT_TRADE_ALLOWED) || !AccountInfoInteger(ACCOUNT_TRADE_EXPERT))return;
 datetime now=TimeTradeServer();
 double seen=GlobalVariableGet(key+"seen");
 datetime start=(datetime)GlobalVariableGet(key+"from"),until=(datetime)GlobalVariableGet(key+"until");
 datetime day=(datetime)GlobalVariableGet(key+"day");
 double goal=GlobalVariableGet(key+"goal");
 if(seen<=0 || TimeLocal()<seen || TimeLocal()-seen>5 || seen!=GlobalVariableGet(key+"seen")
 || start<=0 || now<start || now>=until || day<=0 || goal!=ConfirmedProfitTarget)return;
 if(triggeredDay!=day){
  triggeredDay=day;
  pending=GlobalVariableGet(key+"pendingDay")==day && GlobalVariableGet(key+"hitGoal")==goal;
 }
 GlobalVariableSet(key+"armed",goal);
 GlobalVariableSet(key+"armedAt",(double)TimeLocal());
 if(!pending){
  if(GlobalVariableGet(key+"hitDay")==day && GlobalVariableGet(key+"hitGoal")==goal)return;
  double net=0;
  if(!CurrentNet(start,now,net) || net+1e-8<goal)return;
  pending=true;
  GlobalVariableSet(key+"hitGoal",goal);
  GlobalVariableSet(key+"pendingDay",(double)day);
  GlobalVariableSet(key+"hitDay",(double)day);
  GlobalVariablesFlush();
  Print("Daily net target reached. Closing all open positions for this account.");
 }
 if(GetTickCount64()<retryAt)return;
 retryAt=GetTickCount64()+1000;
 // Close by ticket on both hedging and netting accounts. Recheck remaining volume after each pass.
 for(int i=PositionsTotal()-1;i>=0;i--){
  if(!Matches())return;
  ulong ticket=PositionGetTicket(i);
  if(ticket==0 || !PositionSelectByTicket(ticket))continue;
  string symbol=PositionGetString(POSITION_SYMBOL);
  if(!trade.SetTypeFillingBySymbol(symbol) || !trade.PositionClose(ticket,MaxDeviationPoints)
    || trade.ResultRetcode()!=TRADE_RETCODE_DONE)
    Print("Check remaining position ",ticket,". ",trade.ResultRetcodeDescription());
 }
 if(PositionsTotal()==0 && Matches() && TerminalInfoInteger(TERMINAL_CONNECTED)){
  pending=false;
  GlobalVariableSet(key+"pendingDay",0);
  GlobalVariablesFlush();
  Print("Daily target reached. No open positions remain.");
 }
}
void OnTick(){CheckTarget();}
void OnTimer(){CheckTarget();}
