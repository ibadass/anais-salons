    (() => {
      const previews={spring:'Printemps',summer:'Été',autumn:'Automne',winter:'Hiver'};
      const preview=new URLSearchParams(location.search).get('season');
      if (Object.hasOwn(previews,preview)) {
        document.documentElement.dataset.season=preview;
        document.title=`${previews[preview]} · ${document.title}`;
        return;
      }
      let timer;
      function updateSeason() {
        const now=new Date(), month=now.getMonth();
        document.documentElement.dataset.season=month>=2 && month<=4 ? 'spring' : month>=5 && month<=7 ? 'summer' : month>=8 && month<=10 ? 'autumn' : 'winter';
        const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
        clearTimeout(timer);
        timer=setTimeout(updateSeason,tomorrow-now+100);
      }
      updateSeason();
      document.addEventListener('visibilitychange',() => { if (!document.hidden) updateSeason(); });
    })();
