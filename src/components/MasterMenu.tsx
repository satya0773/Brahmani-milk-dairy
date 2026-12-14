import { Truck, Users } from 'lucide-react';
import React from 'react';
import { NavRoute } from '../types/dairy';

interface MasterMenuProps {
  onNavigate: (route: NavRoute) => void;
  customerCount: number;
  traderCount: number;
}

export const MasterMenu: React.FC<MasterMenuProps> = ({
  onNavigate,
  customerCount,
  traderCount,
}) => {
  // Strictly ONLY 2 Master options: Customer Master & Trader Master
  const items: {
    index: string;
    title: string;
    hindi: string;
    desc: string;
    stat: string;
    route: NavRoute;
    icon: React.ReactNode;
  }[] = [
    {
      index: '01',
      title: 'Customer Master',
      hindi: 'ग्राहक मास्टर',
      desc: 'Customer Code, Customer Name, Mobile Number, City, Address एवं Opening Balance प्रबंधन।',
      stat: `${customerCount} Customers`,
      route: 'customer-master',
      icon: <Users className="w-6 h-6" />,
    },
    {
      index: '02',
      title: 'Trader Master',
      hindi: 'व्यापारी मास्टर',
      desc: 'Trader Code, Trader Name, Mobile Number, City एवं Address प्रबंधन।',
      stat: `${traderCount} Traders`,
      route: 'trader-master',
      icon: <Truck className="w-6 h-6" />,
    },
  ];

  return (
    <div className="max-w-[960px] mx-auto space-y-5">
      <div className="bg-white border border-[#D1E5DF] rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">Master Menu (मास्टर मेनू)</h1>
        <p className="text-sm text-slate-600 mt-1">
          Customer Master एवं Trader Master प्रबंधन।
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {items.map((item) => (
          <button
            key={item.route}
            type="button"
            onClick={() => onNavigate(item.route)}
            className="text-left bg-white hover:bg-[#ECFDF5] border border-[#D1E5DF] hover:border-teal-600 rounded-xl p-6 transition-all cursor-pointer flex flex-col justify-between gap-5"
          >
            <div className="flex items-start justify-between">
              <div className="w-12 h-12 rounded-lg bg-[#E6F7F2] text-teal-800 flex items-center justify-center">
                {item.icon}
              </div>
              <span className="text-xs font-mono-tabular font-semibold text-teal-700">
                {item.index} · {item.stat}
              </span>
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{item.title}</h2>
              <p className="text-xs font-medium text-teal-700 mt-0.5">{item.hindi}</p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">{item.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
