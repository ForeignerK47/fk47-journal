#property strict
#property version "1.202"
#property description "The Journal Lab - MT5 synchronization and position management"
#include <Trade/Trade.mqh>
CTrade trade;
string key="";
long ack=0,failedCount=0;
ulong validUntil=0;
double ConfirmedProfitTarget=0,ConfirmedLoss=0;
bool pending=false;
ulong retryAt=0;

input ulong MaxDeviationPoints=10;
input string JournalUrl="http://127.0.0.1:3000/api/mt5-sync";
input string SyncToken="";
input int SyncSeconds=1;
bool dirty=true;
string Q(string s)
{
 StringReplace(s,"\\","\\\\");
 StringReplace(s,"\"","\\\"");
 StringReplace(s,"\r","\\r");
 StringReplace(s,"\n","\\n");
 StringReplace(s,"\t","\\t");
 return "\""+s+"\"";
}
string Cash(ENUM_ORDER_TYPE side,string sym,double vol,double entry,double level)
{
 double result=0;
 if(level<=0 || !OrderCalcProfit(side,sym,vol,entry,level,result)) return "null";
 return DoubleToString(result,10);
}
string Num(double n){return DoubleToString(n,12);}
int OnInit()
{
 if(StringLen(SyncToken)<32 || SyncSeconds<1 || JournalUrl!="http://127.0.0.1:3000/api/mt5-sync")
 {Print("Configure local journal URL and token.");return INIT_PARAMETERS_INCORRECT;}
 trade.SetDeviationInPoints(MaxDeviationPoints);
 if(!EventSetMillisecondTimer(100))return INIT_FAILED;
 return INIT_SUCCEEDED;
}
void OnDeinit(const int reason){EventKillTimer();}
void OnTradeTransaction(const MqlTradeTransaction &trans,const MqlTradeRequest &request,const MqlTradeResult &result){dirty=true;}

string TargetKey(){return "JL."+IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN))+"."+AccountInfoString(ACCOUNT_SERVER)+".";}
void ShareSession(string headers){
 ConfirmedProfitTarget=0;ConfirmedLoss=0;validUntil=0;
 if(StringLen(key)>50 || key!=TargetKey())return;
 string lines[];
 int count=StringSplit(headers,'\n',lines);
 GlobalVariableSet(key+"seen",0);
 for(int i=0;i<count;i++){
  string line=lines[i];
  StringToLower(line);
  if(StringFind(line,"x-journal-session:")!=0)continue;
  string fields[];
  if(StringSplit(StringSubstr(line,StringLen("x-journal-session:")),'|',fields)!=5)return;
  if(!GlobalVariableSet(key+"from",StringToDouble(fields[0])))return;
  if(!GlobalVariableSet(key+"until",StringToDouble(fields[1])))return;
  if(!GlobalVariableSet(key+"goal",StringToDouble(fields[2])))return;
  if(!GlobalVariableSet(key+"day",StringToDouble(fields[3])))return;
  ConfirmedProfitTarget=StringToDouble(fields[2]);
  ConfirmedLoss=StringToDouble(fields[4]);
  validUntil=GetTickCount64()+5000;
  GlobalVariableSet(key+"seen",(double)TimeLocal());
  return;
 }
}
double PipSize(string sym,long calc){
 long digits=SymbolInfoInteger(sym,SYMBOL_DIGITS);
 if(calc==SYMBOL_CALC_MODE_FOREX || calc==SYMBOL_CALC_MODE_FOREX_NO_LEVERAGE)
  return SymbolInfoDouble(sym,SYMBOL_POINT)*((digits==3 || digits==5)?10:1);
 return SymbolInfoDouble(sym,SYMBOL_TRADE_TICK_SIZE);
}
void Sync()
{
 static datetime last=0;
 static ulong nextSend=0,retry=0;
 if(GetTickCount64()<retry)return;
 ulong nowMs=GetTickCount64();
 if(nowMs<nextSend && !dirty)return;
 nextSend=nowMs+(ulong)SyncSeconds*1000;
 static long watermark=0;
 static bool forceFull=true;
 static bool failed=false;

 static datetime lastError=0;

 if(!TerminalInfoInteger(TERMINAL_CONNECTED))return;
 bool full=forceFull || TimeLocal()-last>=3600;
 bool delta=!full && dirty;
 long nextWatermark=watermark;
 if((full || delta) && !HistorySelect(full ? 0 : (datetime)(watermark/1000),TimeTradeServer()+86400)){Print("HistorySelect failed");return;}
 key=TargetKey();
 string login=IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
 string body="{\"login\":"+Q(login)+",\"server\":"+Q(AccountInfoString(ACCOUNT_SERVER))+",\"currency\":"+Q(AccountInfoString(ACCOUNT_CURRENCY))+",\"deals\":[";
 if(delta) StringReplace(body,"\"deals\":[","\"mode\":\"incremental\",\"deals\":[");
 else if(!full) StringReplace(body,"\"deals\":[","\"mode\":\"snapshot\",\"deals\":[");
 int count=0;
 for(int i=0;(full || delta) && i<HistoryDealsTotal();i++)
 {
  ulong t=HistoryDealGetTicket(i);
  if(t==0){Print("Cannot read deal");return;}
  long type=HistoryDealGetInteger(t,DEAL_TYPE);
  if(type!=DEAL_TYPE_BUY && type!=DEAL_TYPE_SELL)continue;
  long stamp=HistoryDealGetInteger(t,DEAL_TIME_MSC);
  if(delta && stamp<watermark)continue;
  if(stamp>nextWatermark)nextWatermark=stamp;
  long entry=HistoryDealGetInteger(t,DEAL_ENTRY);
  string effect="";
  if(entry==DEAL_ENTRY_IN)effect="in";
  else if(entry==DEAL_ENTRY_OUT)effect="out";
  else if(entry==DEAL_ENTRY_INOUT)effect="inout";
  else if(entry==DEAL_ENTRY_OUT_BY)effect="outby";
  else {Print("Unknown deal entry");return;}
  if(count>=20000){Print("History exceeds 20000 deals; sync stopped.");return;}
  if(count++>0)body+=",";
  double commission=0;
  if(!HistoryDealGetDouble(t,DEAL_COMMISSION,commission)){Print("Cannot read deal commission");return;}
  double fee=-(commission+HistoryDealGetDouble(t,DEAL_SWAP)+HistoryDealGetDouble(t,DEAL_FEE));
  body+="{\"ticket\":"+Q(StringFormat("%I64u",t))+
   ",\"position\":"+Q(IntegerToString(HistoryDealGetInteger(t,DEAL_POSITION_ID)))+
   ",\"symbol\":"+Q(HistoryDealGetString(t,DEAL_SYMBOL))+
   ",\"side\":"+Q(type==DEAL_TYPE_BUY?"buy":"sell")+
   ",\"entry\":"+Q(effect)+
   ",\"time\":"+IntegerToString(HistoryDealGetInteger(t,DEAL_TIME_MSC))+
   ",\"volume\":"+Num(HistoryDealGetDouble(t,DEAL_VOLUME))+
   ",\"price\":"+Num(HistoryDealGetDouble(t,DEAL_PRICE))+
   ",\"fee\":"+Num(fee)+
   ",\"commissionPaid\":"+Num(MathMax(0.0,-commission))+
   ",\"profit\":"+Num(HistoryDealGetDouble(t,DEAL_PROFIT))+"}";
 }
 double armedAt=GlobalVariableGet(key+"armedAt");
 double recent=(double)TimeLocal()-armedAt;
 body+="],\"snapshot\":{\"balance\":"+Num(AccountInfoDouble(ACCOUNT_BALANCE))+",\"equity\":"+Num(AccountInfoDouble(ACCOUNT_EQUITY))
 +",\"execution\":"+IntegerToString(Allowed()?1:0)+",\"ack\":"+IntegerToString(ack)+",\"failed\":"+IntegerToString(failedCount)
 +",\"dual\":1,\"armedLoss\":"+Num(recent>=0 && recent<=3 ? GlobalVariableGet(key+"armedLoss") : 0)+
 ",\"triggerStart\":"+Num(GlobalVariableGet(key+"hitDay"))+
 ",\"triggerTarget\":"+Num(GlobalVariableGet(key+"hitGoal"))+
 ",\"armedTarget\":"+Num(recent>=0 && recent<=3 ? GlobalVariableGet(key+"armed") : 0)+
",\"serverTime\":"+IntegerToString(TimeTradeServer())+
 ",\"floating\":"+Num(AccountInfoDouble(ACCOUNT_PROFIT))+
 ",\"margin\":"+Num(AccountInfoDouble(ACCOUNT_MARGIN))+
 ",\"free\":"+Num(AccountInfoDouble(ACCOUNT_MARGIN_FREE))+
 ",\"leverage\":"+IntegerToString(AccountInfoInteger(ACCOUNT_LEVERAGE))+
 ",\"call\":"+Num(AccountInfoDouble(ACCOUNT_MARGIN_SO_CALL))+
 ",\"stopOut\":"+Num(AccountInfoDouble(ACCOUNT_MARGIN_SO_SO))+
 ",\"mode\":"+IntegerToString(AccountInfoInteger(ACCOUNT_MARGIN_SO_MODE))+
 ",\"positions\":[";
 int total=PositionsTotal();
 for(int i=0;i<total;i++)
 {
  if(PositionGetTicket(i)==0)return;
  if(i>0)body+=",";
  string sym=PositionGetString(POSITION_SYMBOL);
  double vol=PositionGetDouble(POSITION_VOLUME),price=PositionGetDouble(POSITION_PRICE_CURRENT),entry=PositionGetDouble(POSITION_PRICE_OPEN);
  double tick=SymbolInfoDouble(sym,SYMBOL_TRADE_TICK_SIZE),unit=SymbolInfoDouble(sym,SYMBOL_TRADE_TICK_VALUE_LOSS),margin=0;
  ENUM_ORDER_TYPE side=PositionGetInteger(POSITION_TYPE)==POSITION_TYPE_BUY?ORDER_TYPE_BUY:ORDER_TYPE_SELL;
  long calc=SymbolInfoInteger(sym,SYMBOL_TRADE_CALC_MODE);
  bool hasMargin=OrderCalcMargin(side,sym,vol,price,margin);
  body+="{\"id\":"+Q(IntegerToString(PositionGetInteger(POSITION_IDENTIFIER)))+
   ",\"symbol\":"+Q(PositionGetString(POSITION_SYMBOL))+
   ",\"side\":"+Q(PositionGetInteger(POSITION_TYPE)==POSITION_TYPE_BUY?"buy":"sell")+
   ",\"quantity\":"+Num(PositionGetDouble(POSITION_VOLUME))+
   ",\"entry\":"+Num(PositionGetDouble(POSITION_PRICE_OPEN))+
   ",\"sl\":"+Num(PositionGetDouble(POSITION_SL))+
   ",\"tp\":"+Num(PositionGetDouble(POSITION_TP))+
   ",\"baseCurrency\":"+Q(SymbolInfoString(sym,SYMBOL_CURRENCY_BASE))+
   ",\"profitCurrency\":"+Q(SymbolInfoString(sym,SYMBOL_CURRENCY_PROFIT))+
   ",\"forex\":"+((calc==SYMBOL_CALC_MODE_FOREX || calc==SYMBOL_CALC_MODE_FOREX_NO_LEVERAGE)?"1":"0")+
   ",\"price\":"+Num(price)+
   ",\"age\":"+IntegerToString(TimeTradeServer()-PositionGetInteger(POSITION_TIME))+
   ",\"quoteAge\":"+IntegerToString(TimeTradeServer()-SymbolInfoInteger(sym,SYMBOL_TIME))+
   ",\"tickSize\":"+Num(tick)+
   ",\"profitUnit\":"+(tick>0?Num(SymbolInfoDouble(sym,SYMBOL_TRADE_TICK_VALUE_PROFIT)/tick):"null")+
   ",\"pipSize\":"+Num(PipSize(sym,calc))+
   ",\"perUnit\":"+(tick>0 && unit>0?Num(unit/tick):"null")+
   ",\"point\":"+Num(SymbolInfoDouble(sym,SYMBOL_POINT))+
   ",\"step\":"+Num(SymbolInfoDouble(sym,SYMBOL_VOLUME_STEP))+
   ",\"minLot\":"+Num(SymbolInfoDouble(sym,SYMBOL_VOLUME_MIN))+
   ",\"maxLot\":"+Num(SymbolInfoDouble(sym,SYMBOL_VOLUME_MAX))+
   ",\"lotMargin\":"+(hasMargin && vol>0?Num(margin/vol):"null")+
   ",\"slCash\":"+Cash(side,sym,vol,entry,PositionGetDouble(POSITION_SL))+
   ",\"tpCash\":"+Cash(side,sym,vol,entry,PositionGetDouble(POSITION_TP))+
   ",\"profit\":"+Num(PositionGetDouble(POSITION_PROFIT))+"}";
 }
 if(PositionsTotal()!=total)return;
 body+="]}}";
 char data[], response[];
 string headers;
 int n=StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
 if(n<=0)return;
 ArrayResize(data,n-1);
 ResetLastError();
 int status=WebRequest("POST",JournalUrl,"Content-Type: application/json\r\nX-Journal-History: pull\r\nAuthorization: Bearer "+SyncToken+"\r\n",5000,data,response,headers);
 if(status==200){if(key!=TargetKey() || GetTickCount64()-nowMs>4000){validUntil=0;return;} string lower=headers;StringToLower(lower);if(StringFind(lower,"x-journal-command:")>=0)ShareSession(headers);else validUntil=0;if(full || delta){dirty=false;watermark=nextWatermark;}if(full){forceFull=false;last=TimeLocal();}if(failed || full || count>0)Print("Journal sync OK: ",count," deals");failed=false;
  if(StringFind(lower,"x-journal-history:")>=0){forceFull=true;dirty=true;nextSend=0;}
  Commands(headers);}
 else {validUntil=0;retry=GetTickCount64()+5000;dirty=true;forceFull=true;if(!failed || TimeLocal()-lastError>=60){Print("Journal sync failed: HTTP ",status," MT5 error ",GetLastError());lastError=TimeLocal();}failed=true;}
}

bool Allowed(){
 return TerminalInfoInteger(TERMINAL_CONNECTED)&&TerminalInfoInteger(TERMINAL_TRADE_ALLOWED)&&MQLInfoInteger(MQL_TRADE_ALLOWED)&&AccountInfoInteger(ACCOUNT_TRADE_ALLOWED)&&AccountInfoInteger(ACCOUNT_TRADE_EXPERT);
}
bool Matches(){return Allowed() && key==TargetKey() && (ConfirmedProfitTarget>0 || ConfirmedLoss>0) && GetTickCount64()<validUntil;}
bool ExecuteOne(string row){
 string f[];
 if(StringSplit(row,',',f)!=10 || key!=TargetKey() || !Allowed())return false;
 for(int i=PositionsTotal()-1;i>=0;i--){
  ulong ticket=PositionGetTicket(i);
  if(!ticket || IntegerToString(PositionGetInteger(POSITION_IDENTIFIER))!=f[0])continue;
  string sym=PositionGetString(POSITION_SYMBOL);
  bool buy=PositionGetInteger(POSITION_TYPE)==POSITION_TYPE_BUY;
  double vol=PositionGetDouble(POSITION_VOLUME),sl=PositionGetDouble(POSITION_SL),tp=PositionGetDouble(POSITION_TP);
  if((buy?"buy":"sell")!=f[1] || MathAbs(vol-StringToDouble(f[2]))>1e-9 ||
     MathAbs(PositionGetDouble(POSITION_PRICE_OPEN)-StringToDouble(f[3]))>1e-9 ||
     MathAbs(sl-StringToDouble(f[4]))>1e-9 || MathAbs(tp-StringToDouble(f[5]))>1e-9)return false;
  bool ok=false;
  if(f[6]=="levels"){
   double stop=StringToDouble(f[8]),target=StringToDouble(f[9]);
   ok=trade.PositionModify(ticket,stop<0?sl:stop,target<0?tp:target);
  }else{
   if(!trade.SetTypeFillingBySymbol(sym))return false;
   if(f[6]=="close")ok=trade.PositionClose(ticket,MaxDeviationPoints);
   else if(f[6]=="lots" || f[6]=="percent"){
    double lots=StringToDouble(f[7]);
    if(lots<=0 || lots>=vol)return false;
    if(AccountInfoInteger(ACCOUNT_MARGIN_MODE)==ACCOUNT_MARGIN_MODE_RETAIL_HEDGING)
     ok=trade.PositionClosePartial(ticket,lots,MaxDeviationPoints);
    else{
     MqlTradeRequest req={}; MqlTradeResult result={};
     req.action=TRADE_ACTION_DEAL;req.position=ticket;req.symbol=sym;req.volume=lots;
     req.type=buy?ORDER_TYPE_SELL:ORDER_TYPE_BUY;
     req.price=SymbolInfoDouble(sym,buy?SYMBOL_BID:SYMBOL_ASK);
     req.deviation=MaxDeviationPoints;
     long flags=SymbolInfoInteger(sym,SYMBOL_FILLING_MODE);
     req.type_filling=(flags&SYMBOL_FILLING_FOK)!=0?ORDER_FILLING_FOK:ORDER_FILLING_IOC;
     if(!PositionSelectByTicket(ticket)||PositionGetDouble(POSITION_VOLUME)!=vol)return false;
     bool sent=OrderSend(req,result);
     Print("Partial close ",ticket," ",result.retcode," ",result.comment);
     return sent&&result.retcode==TRADE_RETCODE_DONE;
    }
   }
  }
  Print("Position ",ticket," ",trade.ResultRetcodeDescription());
  return ok && trade.ResultRetcode()==TRADE_RETCODE_DONE;
 }
 return false;
}
void Commands(string headers){
 string lines[];
 int n=StringSplit(headers,'\n',lines);
 for(int i=0;i<n;i++){
  string line=lines[i];StringToLower(line);
  if(StringFind(line,"x-journal-command:")!=0)continue;
  string parts[],rows[];
  if(StringSplit(StringSubstr(line,StringLen("x-journal-command:")),'|',parts)!=2)return;
  long seq=StringToInteger(parts[0]);
  if(seq<=0||seq==ack)return;
  ack=seq;failedCount=0;
  int count=StringSplit(parts[1],';',rows);
  for(int j=0;j<count;j++)if(!ExecuteOne(rows[j])){failedCount++;Print("Position action failed or position changed: ",rows[j]);}
  dirty=true;return;
 }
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
 double prior=GlobalVariableGet(key+"hitGoal");
 bool sameLimit=(goal>0 && prior==goal)||(ConfirmedLoss>0 && prior==-ConfirmedLoss);
 pending=GlobalVariableGet(key+"pendingDay")==day && sameLimit;
 GlobalVariableSet(key+"armedLoss",ConfirmedLoss);
 GlobalVariableSet(key+"armed",goal);
 GlobalVariableSet(key+"armedAt",(double)TimeLocal());
 if(!pending){
  bool doneProfit=goal<=0 || (GlobalVariableGet(key+"profitDay")==day && GlobalVariableGet(key+"profitGoal")==goal);
  bool doneLoss=ConfirmedLoss<=0 || (GlobalVariableGet(key+"lossDay")==day && GlobalVariableGet(key+"lossGoal")==ConfirmedLoss);
  if(doneProfit && doneLoss)return;
  double net=0;
  if(!CurrentNet(start,now,net))return;
  bool profitHit=!doneProfit && goal>0 && net+1e-8>=goal;
  bool lossHit=!doneLoss && ConfirmedLoss>0 && net-1e-8<=-ConfirmedLoss;
  if(!profitHit && !lossHit)return;
  pending=true;
  retryAt=0;
  GlobalVariableSet(key+(profitHit?"profitDay":"lossDay"),(double)day);
  GlobalVariableSet(key+(profitHit?"profitGoal":"lossGoal"),profitHit?goal:ConfirmedLoss);
  GlobalVariableSet(key+"hitGoal",profitHit?goal:-ConfirmedLoss);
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
void OnTimer(){CheckTarget();Sync();CheckTarget();}
