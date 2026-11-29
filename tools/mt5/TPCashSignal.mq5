//+------------------------------------------------------------------+
//| TPCashSignal.mq5                                                 |
//| Spielt einen Kassen-Sound und schickt eine Push-Nachricht aufs   |
//| Handy, sobald eine Position per Take Profit geschlossen wird.    |
//| Optional auch bei Stop Loss und bei jedem Gewinn.                |
//+------------------------------------------------------------------+
#property version   "1.00"
#property description "Kassen-Sound + Push bei Take Profit (Gold Sprint 60k)"

input string SoundFile        = "cash.wav";  // Datei im MT5-Ordner "Sounds"
input bool   PushToPhone      = true;        // Push an die MT5-App (MetaQuotes-ID nötig)
input bool   SoundOnAnyProfit = false;       // Auch bei manuell geschlossenem Gewinn
input bool   NotifyStopLoss   = true;        // Push bei Stop Loss
input string OnlySymbol       = "";          // z. B. "XAUUSD"; leer = alle Symbole

int OnInit()
  {
   Print("TPCashSignal aktiv. Sound: ", SoundFile, " | Push: ", PushToPhone ? "an" : "aus");
   return(INIT_SUCCEEDED);
  }

void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
  {
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD)
      return;
   if(!HistoryDealSelect(trans.deal))
      return;

   long entry = HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
   if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_OUT_BY)
      return;

   string sym = HistoryDealGetString(trans.deal, DEAL_SYMBOL);
   if(OnlySymbol != "" && StringFind(sym, OnlySymbol) < 0)
      return;

   long   reason = HistoryDealGetInteger(trans.deal, DEAL_REASON);
   double profit = HistoryDealGetDouble(trans.deal, DEAL_PROFIT)
                 + HistoryDealGetDouble(trans.deal, DEAL_SWAP)
                 + HistoryDealGetDouble(trans.deal, DEAL_COMMISSION);
   double vol    = HistoryDealGetDouble(trans.deal, DEAL_VOLUME);
   double price  = HistoryDealGetDouble(trans.deal, DEAL_PRICE);
   string cur    = AccountInfoString(ACCOUNT_CURRENCY);

   bool isTP = (reason == DEAL_REASON_TP);
   bool isSL = (reason == DEAL_REASON_SL);

   if(isTP || (SoundOnAnyProfit && profit > 0))
     {
      if(!PlaySound(SoundFile))
         PlaySound("alert2.wav");
      string msg = StringFormat("TP erreicht! %s %.2f Lot @ %s  %+.2f %s",
                                sym, vol, DoubleToString(price, _Digits), profit, cur);
      Print(msg);
      if(PushToPhone)
         SendNotification(msg);
      return;
     }

   if(isSL && NotifyStopLoss)
     {
      string msg = StringFormat("Stop Loss: %s %.2f Lot  %+.2f %s - 15 Min Pause, nicht drehen.",
                                sym, vol, profit, cur);
      Print(msg);
      if(PushToPhone)
         SendNotification(msg);
     }
  }
//+------------------------------------------------------------------+
