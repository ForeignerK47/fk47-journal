#property strict
#property version "1.101"
#property description "The Journal Lab - read-only MT5 synchronization"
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
 if(!EventSetMillisecondTimer(250))return INIT_FAILED;
 return INIT_SUCCEEDED;
}
void OnDeinit(const int reason){EventKillTimer();}
void OnTradeTransaction(const MqlTradeTransaction &trans,const MqlTradeRequest &request,const MqlTradeResult &result){dirty=true;}
// The sync EA only publishes session settings to this terminal. It never trades.
string TargetKey(){return "JL."+IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN))+"."+AccountInfoString(ACCOUNT_SERVER)+".";}
void ShareSession(string headers,string key){
 if(StringLen(key)>50 || key!=TargetKey())return;
 string lines[];
 int count=StringSplit(headers,'\n',lines);
 GlobalVariableSet(key+"seen",0);
 for(int i=0;i<count;i++){
  string line=lines[i];
  StringToLower(line);
  if(StringFind(line,"x-journal-session:")!=0)continue;
  string fields[];
  if(StringSplit(StringSubstr(line,StringLen("x-journal-session:")),'|',fields)!=4)return;
  if(!GlobalVariableSet(key+"from",StringToDouble(fields[0])))return;
  if(!GlobalVariableSet(key+"until",StringToDouble(fields[1])))return;
  if(!GlobalVariableSet(key+"goal",StringToDouble(fields[2])))return;
  if(!GlobalVariableSet(key+"day",StringToDouble(fields[3])))return;
  GlobalVariableSet(key+"seen",(double)TimeLocal());
  return;
 }
}
void OnTimer()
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
 string key=TargetKey();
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
 +",\"triggerStart\":"+Num(GlobalVariableGet(key+"hitDay"))+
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
 int status=WebRequest("POST",JournalUrl,"Content-Type: application/json\r\nAuthorization: Bearer "+SyncToken+"\r\n",5000,data,response,headers);
 if(status==200){ShareSession(headers,key);if(full || delta){dirty=false;watermark=nextWatermark;}if(full){forceFull=false;last=TimeLocal();}if(failed || full || count>0)Print("Journal sync OK: ",count," deals");failed=false;}
 else {retry=GetTickCount64()+5000;dirty=true;forceFull=true;if(!failed || TimeLocal()-lastError>=60){Print("Journal sync failed: HTTP ",status," MT5 error ",GetLastError());lastError=TimeLocal();}failed=true;}
}
