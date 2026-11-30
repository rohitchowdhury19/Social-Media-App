import React from 'react';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import { TrendData } from '../Data/TrendData';
import { cn } from '../../utils/clsx';
import { cardClass } from '../../utils/styles';

const TrendCard = () => {
  return (
    <div className={cn(cardClass, 'p-4 flex flex-col gap-3 w-full')}>
      <div className="flex items-center gap-2">
        <TrendingUpRoundedIcon className="text-fbBlue !text-[20px]" />
        <h3 className="text-[15px] font-bold text-fbMuted">Trending topics</h3>
      </div>

      <div className="flex flex-col gap-1.5">
        {TrendData.map((trend) => (
          <div
            className="flex items-center justify-between px-2 py-1.5 -mx-2 rounded-lg hover:bg-fbInput transition"
            key={trend.name}
          >
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-fbText truncate">
                #{trend.name}
              </span>
              <span className="text-xs text-fbMuted">{trend.shares}K talking about this</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TrendCard;
